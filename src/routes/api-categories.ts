import { Hono } from 'hono'

type Bindings = { DB: D1Database }
const api = new Hono<{ Bindings: Bindings }>()

api.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT id, name, slug, parent_id, icon, image_url, sort_order FROM categories ORDER BY parent_id IS NOT NULL, sort_order ASC, name ASC`
  ).all()

  const top = results.filter((r: any) => !r.parent_id)
  const withChildren = top.map((t: any) => ({
    ...t,
    children: results.filter((r: any) => r.parent_id === t.id)
  }))

  return c.json({ categories: withChildren, flat: results })
})

api.get('/:slug/count', async (c) => {
  const slug = c.req.param('slug')
  const cat = await c.env.DB.prepare('SELECT id FROM categories WHERE slug = ?').bind(slug).first()
  if (!cat) return c.json({ count: 0 })
  const res = await c.env.DB.prepare(`SELECT COUNT(*) as cnt FROM products WHERE category_id = ? AND status='active'`).bind(cat.id).first()
  return c.json({ count: res?.cnt || 0 })
})

export default api
