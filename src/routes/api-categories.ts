import { Hono } from 'hono'
import { listActiveProducts, listCategories } from '../lib/firestore-data'
import type { AppBindings, AppVariables } from '../lib/middleware'

const api = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

api.get('/', async (c) => {
  const results = await listCategories()
  const top = results.filter((r) => r.parent_id === null)
  const withChildren = top.map((t) => ({
    ...t,
    children: results.filter((r) => r.parent_id === t.id),
  }))

  return c.json({ categories: withChildren, flat: results })
})

api.get('/:slug/count', async (c) => {
  const slug = c.req.param('slug')
  const [categories, products] = await Promise.all([listCategories(), listActiveProducts()])
  const cat = categories.find((x) => x.slug === slug)
  if (!cat) return c.json({ count: 0 })
  const count = products.filter((p) => String(p.category_id) === String(cat.id) && p.status === 'active').length
  return c.json({ count })
})

export default api
