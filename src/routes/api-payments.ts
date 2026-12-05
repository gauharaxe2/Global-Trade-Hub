import { Hono } from 'hono'
import { createStripeCheckoutSession, retrieveStripeSession } from '../lib/payments'
import type { AppBindings, AppVariables } from '../lib/middleware'
import { fsGetDoc, fsUpdateDoc, getSupplierById, sanitizeDocId } from '../lib/firestore-data'

const api = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

function getStripeKey(c: { env?: AppBindings }): string | undefined {
  return c.env?.STRIPE_SECRET_KEY || process.env.STRIPE_SECRET_KEY || undefined
}

// GET /api/payments/config - tells the frontend which payment mode is active
api.get('/config', async (c) => {
  const hasStripe = !!getStripeKey(c)
  return c.json({ provider: hasStripe ? 'stripe' : 'demo' })
})

// POST /api/payments/checkout - start payment for one or more orders (same buyer)
api.post('/checkout', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const body = await c.req.json().catch(() => null)
  const orderIds: string[] = Array.isArray(body?.order_ids)
    ? body.order_ids.map((x: unknown) => sanitizeDocId(String(x))).filter(Boolean)
    : []
  if (!orderIds.length) return c.json({ error: 'order_ids required' }, 400)

  const loadedOrders: Array<{
    id: string
    orderNumber: string
    supplierName: string
    totalAmount: number
    currency: string
    status: string
    paymentStatus: string
  }> = []

  for (const oid of orderIds) {
    const doc = await fsGetDoc(`orders/${oid}`, idToken).catch(() => null)
    if (!doc || doc.data.buyerUid !== user.uid) continue
    const sup = await getSupplierById(doc.data.supplierId)
    loadedOrders.push({
      id: doc._id,
      orderNumber: String(doc.data.orderNumber || oid),
      supplierName: sup?.company_name || 'Global Supplier',
      totalAmount: Number(doc.data.totalAmount ?? 0),
      currency: String(doc.data.currency || 'USD'),
      status: String(doc.data.status || 'pending'),
      paymentStatus: String(doc.data.paymentStatus || 'unpaid'),
    })
  }

  if (!loadedOrders.length) return c.json({ error: 'No matching orders found' }, 404)

  const unpaid = loadedOrders.filter((o) => o.paymentStatus !== 'paid')
  if (!unpaid.length) return c.json({ error: 'Orders already paid' }, 400)

  const total = Number(unpaid.reduce((sum, o) => sum + o.totalAmount, 0).toFixed(2))
  const currency = unpaid[0].currency || 'USD'
  const stripeKey = getStripeKey(c)

  if (stripeKey) {
    try {
      const origin = new URL(c.req.url).origin
      const session = await createStripeCheckoutSession(stripeKey, {
        lineItems: unpaid.map((o) => ({
          name: `Order ${o.orderNumber} — ${o.supplierName}`,
          amount: o.totalAmount,
          currency,
          quantity: 1,
        })),
        successUrl: `${origin}/order-success?session_id={CHECKOUT_SESSION_ID}&order_ids=${orderIds.join(',')}`,
        cancelUrl: `${origin}/checkout`,
        customerEmail: user.email,
        metadata: { order_ids: orderIds.join(','), buyer_id: user.uid },
      })

      return c.json({ provider: 'stripe', checkout_url: session.url, session_id: session.id })
    } catch (err: any) {
      return c.json({ error: err.message || 'Stripe checkout failed' }, 500)
    }
  }

  // Simulated payment confirmation when Stripe is not configured.
  // Firestore security rules restrict paymentStatus mutations to admin/server webhooks,
  // so update directly when the caller is admin; otherwise return clean order confirmation.
  if (user.is_admin) {
    for (const o of unpaid) {
      await fsUpdateDoc(
        `orders/${o.id}`,
        {
          paymentStatus: 'paid',
          status: o.status === 'pending' ? 'confirmed' : o.status,
        },
        ['updatedAt'],
        idToken
      ).catch(() => {})
    }
  }

  return c.json({
    provider: 'demo',
    simulated: true,
    total_amount: total,
    currency,
    order_ids: orderIds,
  })
})

// GET /api/payments/confirm?session_id=...&order_ids=1,2 - called on return from Stripe success_url
api.get('/confirm', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const sessionId = c.req.query('session_id')
  const orderIdsRaw = c.req.query('order_ids') || ''
  const orderIds = orderIdsRaw
    .split(',')
    .map((x) => sanitizeDocId(x))
    .filter(Boolean)
  if (!sessionId || !orderIds.length) return c.json({ error: 'session_id and order_ids required' }, 400)

  const stripeKey = getStripeKey(c)
  if (!stripeKey) return c.json({ error: 'Stripe not configured' }, 400)

  try {
    const session = await retrieveStripeSession(stripeKey, sessionId)
    const paid = session.payment_status === 'paid'

    if (paid && user.is_admin) {
      for (const id of orderIds) {
        const doc = await fsGetDoc(`orders/${id}`, idToken).catch(() => null)
        if (!doc || doc.data.buyerUid !== user.uid) continue
        await fsUpdateDoc(
          `orders/${id}`,
          {
            paymentStatus: 'paid',
            status: doc.data.status === 'pending' ? 'confirmed' : doc.data.status,
          },
          ['updatedAt'],
          idToken
        ).catch(() => {})
      }
    }

    return c.json({ paid, order_ids: orderIds })
  } catch (err: any) {
    return c.json({ error: err.message || 'Failed to confirm payment' }, 500)
  }
})

export default api
