import { Hono } from 'hono'
import { generateOrderNumber } from '../lib/auth'
import type { AppBindings, AppVariables } from '../lib/middleware'
import {
  clamp,
  fsCommit,
  fsGetDoc,
  fsRunQuery,
  fsUpdateDoc,
  generateNumericId,
  getProductById,
  getSupplierById,
  getSupplierByOwnerUid,
  listSuppliers,
  nonNeg,
  normalizeId,
  sanitizeDocId,
} from '../lib/firestore-data'
import { FirestoreApiError, type FsCommitWrite } from '../lib/firestore-rest'

const api = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

function mapOrder(docId: string, d: Record<string, any>) {
  return {
    id: normalizeId(d.id ?? docId),
    order_number: String(d.orderNumber || ''),
    buyer_id: String(d.buyerUid || ''),
    supplier_id: normalizeId(d.supplierId || 0),
    supplier_owner_uid: String(d.supplierOwnerUid || ''),
    subtotal: Number(d.subtotal ?? 0),
    shipping_fee: Number(d.shippingFee ?? 0),
    total_amount: Number(d.totalAmount ?? 0),
    currency: String(d.currency || 'USD'),
    status: String(d.status || 'pending'),
    payment_status: String(d.paymentStatus || 'unpaid'),
    payment_method: String(d.paymentMethod || 'bank_transfer'),
    incoterm: String(d.incoterm || 'FOB'),
    shipping_country: String(d.shippingCountry || ''),
    tracking_number: d.trackingNumber ? String(d.trackingNumber) : null,
    notes: d.notes ? String(d.notes) : '',
    created_at: String(d.createdAt || new Date().toISOString()),
    updated_at: String(d.updatedAt || new Date().toISOString()),
  }
}

// POST /api/orders - checkout (creates one order per supplier from cart)
api.post('/', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const body = await c.req.json().catch(() => ({}))
  const { shipping_address, shipping_country, payment_method, incoterm, notes } = body as Record<string, any>

  try {
    const cartDocs = await fsRunQuery({
      parentPath: `users/${user.uid}`,
      collectionId: 'cartItems',
      limit: 100,
      idToken,
    })

    if (!cartDocs.length) return c.json({ error: 'Cart is empty' }, 400)

    // Save shipping address to isolated user private doc if supplied
    if (shipping_address && String(shipping_address).trim()) {
      await fsUpdateDoc(
        `users/${user.uid}/private/info`,
        { shippingAddress: clamp(shipping_address, 500) },
        ['updatedAt'],
        idToken
      ).catch(() => {})
    }

    // Resolve products & group by supplierId
    const bySupplier = new Map<string, Array<{
      cartDocId: string
      productId: string
      title: string
      priceMin: number
      currency: string
      quantity: number
    }>>()

    for (const doc of cartDocs) {
      const productId = sanitizeDocId(doc.data.productId || doc._id)
      const quantity = Math.max(1, Math.floor(Number(doc.data.quantity || 1)))
      const product = await getProductById(productId, idToken)
      if (!product) continue
      const supId = String(product.supplier_id)
      const list = bySupplier.get(supId) || []
      list.push({
        cartDocId: doc._id,
        productId: String(product.id),
        title: product.title,
        priceMin: nonNeg(product.price_min, 0),
        currency: product.currency || 'USD',
        quantity,
      })
      bySupplier.set(supId, list)
    }

    if (bySupplier.size === 0) return c.json({ error: 'Cart contains no available products' }, 400)

    const createdOrders: Array<{ id: number | string; order_number: string; total_amount: number }> = []
    const writes: FsCommitWrite[] = []

    for (const [supplierId, items] of bySupplier.entries()) {
      const supDoc = await fsGetDoc(`suppliers/${supplierId}`, idToken).catch(() => null)
      const supplierOwnerUid = supDoc?.data?.ownerUid ? String(supDoc.data.ownerUid) : ''
      if (!supplierOwnerUid) {
        return c.json(
          { error: 'Catalog supplier is not yet seeded in Firestore. Please sign in as admin to initialize the catalog.' },
          400
        )
      }

      const subtotal = Number(items.reduce((sum, i) => sum + i.priceMin * i.quantity, 0).toFixed(2))
      const shippingFee = 0
      const total = Number((subtotal + shippingFee).toFixed(2))
      const orderNumber = generateOrderNumber()
      const orderId = generateNumericId()

      const orderData: Record<string, unknown> = {
        id: orderId,
        orderNumber: clamp(orderNumber, 64),
        buyerUid: user.uid,
        supplierId,
        supplierOwnerUid,
        subtotal,
        shippingFee,
        totalAmount: total,
        currency: clamp(items[0]?.currency || 'USD', 10),
        status: 'pending',
        paymentStatus: 'unpaid',
        paymentMethod: clamp(payment_method || 'bank_transfer', 40),
        incoterm: clamp(incoterm || 'FOB', 20),
      }
      if (shipping_country) orderData.shippingCountry = clamp(shipping_country, 80)
      if (notes) orderData.notes = clamp(notes, 1000)

      writes.push({
        type: 'create',
        path: `orders/${orderId}`,
        data: orderData,
        serverTimestampFields: ['createdAt', 'updatedAt'],
      })

      for (const item of items) {
        const itemId = generateNumericId()
        writes.push({
          type: 'create',
          path: `orders/${orderId}/items/${itemId}`,
          data: {
            orderId,
            buyerUid: user.uid,
            supplierOwnerUid,
            productId: item.productId,
            productTitle: clamp(item.title, 200) || 'Product',
            quantity: item.quantity,
            unitPrice: item.priceMin,
            lineTotal: Number((item.priceMin * item.quantity).toFixed(2)),
          },
        })
      }

      createdOrders.push({ id: normalizeId(orderId), order_number: orderNumber, total_amount: total })
    }

    for (const doc of cartDocs) {
      writes.push({ type: 'delete', path: `users/${user.uid}/cartItems/${doc._id}` })
    }

    await fsCommit(writes, idToken)
    return c.json({ success: true, orders: createdOrders })
  } catch (err: any) {
    if (err instanceof FirestoreApiError) {
      return c.json({ error: err.message }, err.status === 403 ? 403 : 400)
    }
    return c.json({ error: err?.message || 'Failed to place order' }, 500)
  }
})

// GET /api/orders - buyer's orders or seller's orders
api.get('/', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const isSeller = user.role === 'manufacturer' || user.role === 'wholesaler'
  const whereField = isSeller ? 'supplierOwnerUid' : 'buyerUid'

  try {
    const [orderDocs, suppliers] = await Promise.all([
      fsRunQuery({
        collectionId: 'orders',
        where: [{ field: whereField, op: 'EQUAL', value: user.uid }],
        limit: 100,
        idToken,
      }),
      listSuppliers(),
    ])

    const supMap = new Map(suppliers.map((s) => [String(s.id), s]))
    const profileCache = new Map<string, { fullName: string; companyName: string }>()

    const orders = await Promise.all(
      orderDocs.map(async (doc) => {
        const base = mapOrder(doc._id, doc.data)
        const sup = supMap.get(String(base.supplier_id))
        if (isSeller) {
          let buyer = profileCache.get(base.buyer_id)
          if (!buyer) {
            const p = await fsGetDoc(`userProfiles/${base.buyer_id}`, idToken).catch(() => null)
            buyer = {
              fullName: String(p?.data?.fullName || 'Verified Buyer'),
              companyName: String(p?.data?.companyName || ''),
            }
            profileCache.set(base.buyer_id, buyer)
          }
          return {
            ...base,
            buyer_name: buyer.fullName,
            buyer_company: buyer.companyName,
            supplier_name: sup?.company_name || '',
            supplier_slug: sup?.slug || '',
          }
        }
        return {
          ...base,
          supplier_name: sup?.company_name || 'Global Supplier',
          supplier_slug: sup?.slug || '',
        }
      })
    )

    orders.sort((a, b) => b.created_at.localeCompare(a.created_at))
    return c.json({ orders })
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to load orders' }, 500)
  }
})

// GET /api/orders/:id
api.get('/:id', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const id = sanitizeDocId(c.req.param('id'))
  if (!id) return c.json({ error: 'Invalid order ID' }, 400)

  try {
    const orderDoc = await fsGetDoc(`orders/${id}`, idToken)
    if (!orderDoc) return c.json({ error: 'Order not found' }, 404)

    const base = mapOrder(orderDoc._id, orderDoc.data)
    if (base.buyer_id !== user.uid && base.supplier_owner_uid !== user.uid && !user.is_admin) {
      return c.json({ error: 'Access denied' }, 403)
    }

    const [sup, buyerProfile, itemDocs] = await Promise.all([
      getSupplierById(base.supplier_id),
      fsGetDoc(`userProfiles/${base.buyer_id}`, idToken).catch(() => null),
      fsRunQuery({
        parentPath: `orders/${id}`,
        collectionId: 'items',
        where: [
          {
            field: base.buyer_id === user.uid ? 'buyerUid' : 'supplierOwnerUid',
            op: 'EQUAL',
            value: user.uid,
          },
        ],
        limit: 100,
        idToken,
      }).catch(() => []),
    ])

    let shippingAddress = ''
    if (base.buyer_id === user.uid) {
      const priv = await fsGetDoc(`users/${user.uid}/private/info`, idToken).catch(() => null)
      shippingAddress = String(priv?.data?.shippingAddress || '')
    }

    const items = await Promise.all(
      itemDocs.map(async (it) => {
        const prod = await getProductById(it.data.productId, idToken).catch(() => null)
        return {
          id: normalizeId(it._id),
          order_id: base.id,
          product_id: normalizeId(it.data.productId),
          product_title: String(it.data.productTitle || prod?.title || 'Product'),
          product_image: prod?.main_image || '',
          quantity: Number(it.data.quantity ?? 1),
          unit_price: Number(it.data.unitPrice ?? 0),
          line_total: Number(it.data.lineTotal ?? 0),
        }
      })
    )

    return c.json({
      order: {
        ...base,
        shipping_address: shippingAddress,
        supplier_name: sup?.company_name || 'Global Supplier',
        supplier_slug: sup?.slug || '',
        buyer_name: String(buyerProfile?.data?.fullName || (base.buyer_id === user.uid ? user.full_name : 'Verified Buyer')),
        buyer_email: base.buyer_id === user.uid ? user.email : '',
      },
      items,
    })
  } catch (err: any) {
    if (err instanceof FirestoreApiError && err.status === 403) {
      return c.json({ error: 'Access denied' }, 403)
    }
    return c.json({ error: err?.message || 'Failed to load order' }, 500)
  }
})

// PUT /api/orders/:id/status - seller updates status
api.put('/:id/status', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken || !['manufacturer', 'wholesaler'].includes(user.role)) {
    return c.json({ error: 'Seller account required' }, 403)
  }
  const id = sanitizeDocId(c.req.param('id'))
  const body = await c.req.json().catch(() => null)
  if (!id || !body || !body.status) return c.json({ error: 'status required' }, 400)

  const supplier = await getSupplierByOwnerUid(user.uid, idToken)
  if (!supplier && !user.is_admin) return c.json({ error: 'Supplier not found' }, 404)

  const validStatuses = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled']
  if (!validStatuses.includes(body.status)) return c.json({ error: 'Invalid status' }, 400)

  try {
    const orderDoc = await fsGetDoc(`orders/${id}`, idToken)
    if (!orderDoc) return c.json({ error: 'Order not found' }, 404)
    if (orderDoc.data.supplierOwnerUid !== user.uid && !user.is_admin) {
      return c.json({ error: 'Access denied' }, 403)
    }

    const patch: Record<string, unknown> = { status: body.status }
    if (body.tracking_number) {
      patch.trackingNumber = clamp(body.tracking_number, 120)
    }

    await fsUpdateDoc(`orders/${id}`, patch, ['updatedAt'], idToken)
    return c.json({ success: true })
  } catch (err: any) {
    if (err instanceof FirestoreApiError) {
      return c.json({ error: err.message }, err.status === 403 ? 403 : 400)
    }
    return c.json({ error: err?.message || 'Failed to update order status' }, 500)
  }
})

export default api
