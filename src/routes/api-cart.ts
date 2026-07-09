import { Hono } from 'hono'

type Bindings = { DB: D1Database }
const api = new Hono<{ Bindings: Bindings }>()

api.get('/', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ items: [], subtotal: 0 })

  const { results } = await c.env.DB.prepare(
    `SELECT ci.id as cart_id, ci.quantity, p.id as product_id, p.title, p.slug, p.main_image,
            p.price_min, p.price_max, p.currency, p.min_order_qty, p.unit,
            s.id as supplier_id, s.company_name as supplier_name
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id
     JOIN suppliers s ON s.id = p.supplier_id
     WHERE ci.user_id = ?
     ORDER BY ci.created_at DESC`
  )
    .bind(user.id)
    .all()

  let subtotal = 0
  for (const item of results as any[]) {
    subtotal += item.price_min * item.quantity
  }

  return c.json({ items: results, subtotal })
})

api.post('/', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)

  const body = await c.req.json().catch(() => null)
  if (!body || !body.product_id) return c.json({ error: 'product_id required' }, 400)

  const product = await c.env.DB.prepare('SELECT id, min_order_qty FROM products WHERE id = ?').bind(body.product_id).first()
  if (!product) return c.json({ error: 'Product not found' }, 404)

  const qty = Math.max(body.quantity || product.min_order_qty, product.min_order_qty as number)

  const existing = await c.env.DB.prepare('SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ?')
    .bind(user.id, body.product_id)
    .first()

  if (existing) {
    await c.env.DB.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').bind(qty, existing.id).run()
  } else {
    await c.env.DB.prepare('INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)')
      .bind(user.id, body.product_id, qty)
      .run()
  }

  const countRes = await c.env.DB.prepare('SELECT COUNT(*) as cnt FROM cart_items WHERE user_id = ?').bind(user.id).first()
  return c.json({ success: true, cart_count: countRes?.cnt || 0 })
})

api.put('/:id', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)
  const id = parseInt(c.req.param('id'))
  const body = await c.req.json().catch(() => null)
  if (!body || !body.quantity) return c.json({ error: 'quantity required' }, 400)

  await c.env.DB.prepare('UPDATE cart_items SET quantity = ? WHERE id = ? AND user_id = ?')
    .bind(body.quantity, id, user.id)
    .run()
  return c.json({ success: true })
})

api.delete('/:id', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)
  const id = parseInt(c.req.param('id'))
  await c.env.DB.prepare('DELETE FROM cart_items WHERE id = ? AND user_id = ?').bind(id, user.id).run()
  return c.json({ success: true })
})

api.get('/count', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ count: 0 })
  const res = await c.env.DB.prepare('SELECT COUNT(*) as cnt FROM cart_items WHERE user_id = ?').bind(user.id).first()
  return c.json({ count: res?.cnt || 0 })
})

export default api
