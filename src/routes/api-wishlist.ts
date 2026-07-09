import { Hono } from 'hono'

type Bindings = { DB: D1Database }
const api = new Hono<{ Bindings: Bindings }>()

api.get('/', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ items: [] })
  const { results } = await c.env.DB.prepare(
    `SELECT w.id as wishlist_id, p.id as product_id, p.title, p.slug, p.main_image, p.price_min, p.price_max, p.currency, p.rating
     FROM wishlist w JOIN products p ON p.id = w.product_id WHERE w.user_id = ? ORDER BY w.created_at DESC`
  )
    .bind(user.id)
    .all()
  return c.json({ items: results })
})

api.post('/', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)
  const body = await c.req.json().catch(() => null)
  if (!body || !body.product_id) return c.json({ error: 'product_id required' }, 400)

  const existing = await c.env.DB.prepare('SELECT id FROM wishlist WHERE user_id = ? AND product_id = ?')
    .bind(user.id, body.product_id)
    .first()
  if (existing) {
    await c.env.DB.prepare('DELETE FROM wishlist WHERE id = ?').bind(existing.id).run()
    return c.json({ success: true, wishlisted: false })
  }
  await c.env.DB.prepare('INSERT INTO wishlist (user_id, product_id) VALUES (?, ?)').bind(user.id, body.product_id).run()
  return c.json({ success: true, wishlisted: true })
})

api.delete('/:id', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)
  const id = parseInt(c.req.param('id'))
  await c.env.DB.prepare('DELETE FROM wishlist WHERE id = ? AND user_id = ?').bind(id, user.id).run()
  return c.json({ success: true })
})

export default api
