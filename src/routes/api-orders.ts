import { Hono } from 'hono'
import { generateOrderNumber } from '../lib/auth'

type Bindings = { DB: D1Database }
const api = new Hono<{ Bindings: Bindings }>()

// POST /api/orders - checkout (creates one order per supplier from cart)
api.post('/', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)

  const body = await c.req.json().catch(() => ({}))
  const { shipping_address, shipping_country, payment_method, incoterm, notes } = body

  const { results: cartItems } = await c.env.DB.prepare(
    `SELECT ci.quantity, p.id as product_id, p.title, p.main_image, p.price_min, p.supplier_id
     FROM cart_items ci JOIN products p ON p.id = ci.product_id WHERE ci.user_id = ?`
  )
    .bind(user.id)
    .all()

  if (!cartItems.length) return c.json({ error: 'Cart is empty' }, 400)

  // Group by supplier
  const bySupplier: Record<number, any[]> = {}
  for (const item of cartItems as any[]) {
    if (!bySupplier[item.supplier_id]) bySupplier[item.supplier_id] = []
    bySupplier[item.supplier_id].push(item)
  }

  const createdOrders = []
  for (const supplierId of Object.keys(bySupplier)) {
    const items = bySupplier[Number(supplierId)]
    const subtotal = items.reduce((sum, i) => sum + i.price_min * i.quantity, 0)
    const shippingFee = 0
    const total = subtotal + shippingFee
    const orderNumber = generateOrderNumber()

    const result = await c.env.DB.prepare(
      `INSERT INTO orders (order_number, buyer_id, supplier_id, subtotal, shipping_fee, total_amount,
        payment_method, incoterm, shipping_address, shipping_country, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        orderNumber, user.id, Number(supplierId), subtotal, shippingFee, total,
        payment_method || 'bank_transfer', incoterm || 'FOB',
        shipping_address || '', shipping_country || '', notes || ''
      )
      .run()

    const orderId = result.meta.last_row_id as number

    for (const item of items) {
      await c.env.DB.prepare(
        `INSERT INTO order_items (order_id, product_id, product_title, product_image, quantity, unit_price, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(orderId, item.product_id, item.title, item.main_image, item.quantity, item.price_min, item.price_min * item.quantity)
        .run()

      await c.env.DB.prepare('UPDATE products SET total_orders = total_orders + 1 WHERE id = ?').bind(item.product_id).run()
    }

    createdOrders.push({ id: orderId, order_number: orderNumber, total_amount: total })
  }

  await c.env.DB.prepare('DELETE FROM cart_items WHERE user_id = ?').bind(user.id).run()

  return c.json({ success: true, orders: createdOrders })
})

// GET /api/orders - buyer's orders or seller's orders
api.get('/', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)

  let sql: string
  let params: any[]

  if (user.role === 'manufacturer' || user.role === 'wholesaler') {
    const supplier = await c.env.DB.prepare('SELECT id FROM suppliers WHERE user_id = ?').bind(user.id).first()
    if (!supplier) return c.json({ orders: [] })
    sql = `SELECT o.*, u.full_name as buyer_name, u.company_name as buyer_company
           FROM orders o JOIN users u ON u.id = o.buyer_id WHERE o.supplier_id = ? ORDER BY o.created_at DESC`
    params = [supplier.id]
  } else {
    sql = `SELECT o.*, s.company_name as supplier_name, s.slug as supplier_slug
           FROM orders o JOIN suppliers s ON s.id = o.supplier_id WHERE o.buyer_id = ? ORDER BY o.created_at DESC`
    params = [user.id]
  }

  const { results } = await c.env.DB.prepare(sql).bind(...params).all()
  return c.json({ orders: results })
})

// GET /api/orders/:id
api.get('/:id', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)
  const id = parseInt(c.req.param('id'))

  const order = await c.env.DB.prepare(
    `SELECT o.*, s.company_name as supplier_name, s.slug as supplier_slug, u.full_name as buyer_name, u.email as buyer_email
     FROM orders o JOIN suppliers s ON s.id = o.supplier_id JOIN users u ON u.id = o.buyer_id
     WHERE o.id = ?`
  )
    .bind(id)
    .first()

  if (!order) return c.json({ error: 'Order not found' }, 404)

  // Access check: buyer or supplier owner
  const supplier = await c.env.DB.prepare('SELECT user_id FROM suppliers WHERE id = ?').bind(order.supplier_id).first()
  if (order.buyer_id !== user.id && supplier?.user_id !== user.id) {
    return c.json({ error: 'Access denied' }, 403)
  }

  const { results: items } = await c.env.DB.prepare('SELECT * FROM order_items WHERE order_id = ?').bind(id).all()

  return c.json({ order, items })
})

// PUT /api/orders/:id/status - seller updates status
api.put('/:id/status', async (c) => {
  const user = c.get('user')
  if (!user || !['manufacturer', 'wholesaler'].includes(user.role)) {
    return c.json({ error: 'Seller account required' }, 403)
  }
  const id = parseInt(c.req.param('id'))
  const body = await c.req.json().catch(() => null)
  if (!body || !body.status) return c.json({ error: 'status required' }, 400)

  const supplier = await c.env.DB.prepare('SELECT id FROM suppliers WHERE user_id = ?').bind(user.id).first()
  if (!supplier) return c.json({ error: 'Supplier not found' }, 404)

  const validStatuses = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled']
  if (!validStatuses.includes(body.status)) return c.json({ error: 'Invalid status' }, 400)

  await c.env.DB.prepare('UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND supplier_id = ?')
    .bind(body.status, id, supplier.id)
    .run()

  if (body.tracking_number) {
    await c.env.DB.prepare('UPDATE orders SET tracking_number = ? WHERE id = ?').bind(body.tracking_number, id).run()
  }

  return c.json({ success: true })
})

export default api
