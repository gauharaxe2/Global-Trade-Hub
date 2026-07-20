import { Hono } from 'hono'
import { createStripeCheckoutSession, retrieveStripeSession } from '../lib/payments'

type Bindings = { DB: D1Database; STRIPE_SECRET_KEY?: string }
const api = new Hono<{ Bindings: Bindings }>()

// GET /api/payments/config - tells the frontend which payment mode is active
api.get('/config', async (c) => {
  const hasStripe = !!c.env.STRIPE_SECRET_KEY
  return c.json({ provider: hasStripe ? 'stripe' : 'demo' })
})

// POST /api/payments/checkout - start payment for one or more orders (same buyer)
// body: { order_ids: number[] }
api.post('/checkout', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)

  const body = await c.req.json().catch(() => null)
  const orderIds: number[] = Array.isArray(body?.order_ids) ? body.order_ids.map((x: any) => Number(x)) : []
  if (!orderIds.length) return c.json({ error: 'order_ids required' }, 400)

  const placeholders = orderIds.map(() => '?').join(',')
  const { results: orders } = await c.env.DB.prepare(
    `SELECT o.*, s.company_name as supplier_name FROM orders o JOIN suppliers s ON s.id = o.supplier_id
     WHERE o.id IN (${placeholders}) AND o.buyer_id = ?`
  )
    .bind(...orderIds, user.id)
    .all()

  if (!orders.length) return c.json({ error: 'No matching orders found' }, 404)

  const unpaid = (orders as any[]).filter((o) => o.payment_status !== 'paid')
  if (!unpaid.length) return c.json({ error: 'Orders already paid' }, 400)

  const total = unpaid.reduce((sum, o) => sum + o.total_amount, 0)
  const currency = (unpaid[0].currency as string) || 'USD'
  const stripeKey = c.env.STRIPE_SECRET_KEY

  if (stripeKey) {
    // Real Stripe Checkout
    try {
      const origin = new URL(c.req.url).origin
      const session = await createStripeCheckoutSession(stripeKey, {
        lineItems: unpaid.map((o) => ({
          name: `Order ${o.order_number} — ${o.supplier_name}`,
          amount: o.total_amount,
          currency,
          quantity: 1
        })),
        successUrl: `${origin}/order-success?session_id={CHECKOUT_SESSION_ID}&order_ids=${orderIds.join(',')}`,
        cancelUrl: `${origin}/checkout`,
        customerEmail: user.email,
        metadata: { order_ids: orderIds.join(','), buyer_id: String(user.id) }
      })

      for (const o of unpaid) {
        await c.env.DB.prepare(
          `INSERT INTO payments (order_id, buyer_id, amount, currency, provider, provider_ref, status) VALUES (?, ?, ?, ?, 'stripe', ?, 'pending')`
        )
          .bind(o.id, user.id, o.total_amount, currency, session.id)
          .run()
        await c.env.DB.prepare(`UPDATE orders SET payment_provider = 'stripe', payment_ref = ? WHERE id = ?`)
          .bind(session.id, o.id)
          .run()
      }

      return c.json({ provider: 'stripe', checkout_url: session.url, session_id: session.id })
    } catch (err: any) {
      return c.json({ error: err.message || 'Stripe checkout failed' }, 500)
    }
  }

  // Demo/simulated payment mode — no live gateway configured.
  // Instantly "succeeds" so the full order lifecycle can be demonstrated end-to-end.
  const demoRef = `demo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  for (const o of unpaid) {
    await c.env.DB.prepare(
      `INSERT INTO payments (order_id, buyer_id, amount, currency, provider, provider_ref, status) VALUES (?, ?, ?, ?, 'demo', ?, 'succeeded')`
    )
      .bind(o.id, user.id, o.total_amount, currency, demoRef)
      .run()
    await c.env.DB.prepare(
      `UPDATE orders SET payment_status = 'paid', payment_provider = 'demo', payment_ref = ?, paid_at = CURRENT_TIMESTAMP,
       status = CASE WHEN status = 'pending' THEN 'confirmed' ELSE status END WHERE id = ?`
    )
      .bind(demoRef, o.id)
      .run()
  }

  return c.json({ provider: 'demo', simulated: true, total_amount: total, currency, order_ids: orderIds })
})

// GET /api/payments/confirm?session_id=...&order_ids=1,2 - called on return from Stripe success_url
api.get('/confirm', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)

  const sessionId = c.req.query('session_id')
  const orderIdsRaw = c.req.query('order_ids') || ''
  const orderIds = orderIdsRaw.split(',').map((x) => parseInt(x)).filter(Boolean)
  if (!sessionId || !orderIds.length) return c.json({ error: 'session_id and order_ids required' }, 400)

  const stripeKey = c.env.STRIPE_SECRET_KEY
  if (!stripeKey) return c.json({ error: 'Stripe not configured' }, 400)

  try {
    const session = await retrieveStripeSession(stripeKey, sessionId)
    const paid = session.payment_status === 'paid'

    if (paid) {
      for (const id of orderIds) {
        await c.env.DB.prepare(
          `UPDATE orders SET payment_status = 'paid', paid_at = CURRENT_TIMESTAMP,
           status = CASE WHEN status = 'pending' THEN 'confirmed' ELSE status END
           WHERE id = ? AND buyer_id = ? AND payment_ref = ?`
        )
          .bind(id, user.id, sessionId)
          .run()
        await c.env.DB.prepare(`UPDATE payments SET status = 'succeeded' WHERE order_id = ? AND provider_ref = ?`)
          .bind(id, sessionId)
          .run()
      }
    }

    return c.json({ paid, order_ids: orderIds })
  } catch (err: any) {
    return c.json({ error: err.message || 'Failed to confirm payment' }, 500)
  }
})

export default api
