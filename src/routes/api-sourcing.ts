import { Hono } from 'hono'

type Bindings = { DB: D1Database }
const api = new Hono<{ Bindings: Bindings }>()

// GET /api/sourcing - current user's sourced/saved product list
api.get('/', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)

  const { results } = await c.env.DB.prepare(
    `SELECT sp.*, p.title, p.slug, p.main_image, p.price_min, p.price_max, p.currency, p.min_order_qty, p.unit,
            s.company_name as supplier_name, s.country as supplier_country
     FROM sourced_products sp
     JOIN products p ON p.id = sp.product_id
     JOIN suppliers s ON s.id = p.supplier_id
     WHERE sp.user_id = ? ORDER BY sp.created_at DESC`
  )
    .bind(user.id)
    .all()

  return c.json({ sourced: results })
})

// POST /api/sourcing - save a product to sourcing list
// body: { product_id, custom_title?, custom_price?, notes? }
api.post('/', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)

  const body = await c.req.json().catch(() => null)
  if (!body || !body.product_id) return c.json({ error: 'product_id required' }, 400)

  const product = await c.env.DB.prepare('SELECT id FROM products WHERE id = ?').bind(body.product_id).first()
  if (!product) return c.json({ error: 'Product not found' }, 404)

  try {
    const result = await c.env.DB.prepare(
      `INSERT INTO sourced_products (user_id, product_id, custom_title, custom_price, notes) VALUES (?, ?, ?, ?, ?)`
    )
      .bind(user.id, body.product_id, body.custom_title || null, body.custom_price || null, body.notes || null)
      .run()
    return c.json({ success: true, id: result.meta.last_row_id })
  } catch (err: any) {
    if (String(err.message || '').includes('UNIQUE')) {
      return c.json({ error: 'Already in your sourcing list' }, 409)
    }
    return c.json({ error: 'Failed to add to sourcing list' }, 500)
  }
})

// PUT /api/sourcing/:id
api.put('/:id', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)
  const id = parseInt(c.req.param('id'))
  const body = await c.req.json().catch(() => null)
  if (!body) return c.json({ error: 'Invalid body' }, 400)

  const fields = ['custom_title', 'custom_price', 'notes']
  const updates: string[] = []
  const values: any[] = []
  for (const f of fields) {
    if (body[f] !== undefined) {
      updates.push(`${f} = ?`)
      values.push(body[f])
    }
  }
  if (!updates.length) return c.json({ error: 'No fields to update' }, 400)
  values.push(id, user.id)
  await c.env.DB.prepare(`UPDATE sourced_products SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`).bind(...values).run()
  return c.json({ success: true })
})

// DELETE /api/sourcing/:id
api.delete('/:id', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)
  const id = parseInt(c.req.param('id'))
  await c.env.DB.prepare('DELETE FROM sourced_products WHERE id = ? AND user_id = ?').bind(id, user.id).run()
  return c.json({ success: true })
})

// POST /api/sourcing/:id/import - import a sourced product to a connected store (creates a product_listing)
// body: { store_connection_id }
api.post('/:id/import', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)
  const id = parseInt(c.req.param('id'))
  const body = await c.req.json().catch(() => null)
  if (!body || !body.store_connection_id) return c.json({ error: 'store_connection_id required' }, 400)

  const sourced = await c.env.DB.prepare('SELECT * FROM sourced_products WHERE id = ? AND user_id = ?').bind(id, user.id).first()
  if (!sourced) return c.json({ error: 'Sourced product not found' }, 404)

  const store = await c.env.DB.prepare('SELECT id FROM store_connections WHERE id = ? AND user_id = ?')
    .bind(body.store_connection_id, user.id)
    .first()
  if (!store) return c.json({ error: 'Store connection not found' }, 404)

  const product = await c.env.DB.prepare('SELECT price_min FROM products WHERE id = ?').bind(sourced.product_id).first()

  try {
    const result = await c.env.DB.prepare(
      `INSERT INTO product_listings (product_id, store_connection_id, listed_price, sync_status) VALUES (?, ?, ?, 'pending')`
    )
      .bind(sourced.product_id, body.store_connection_id, sourced.custom_price || product?.price_min || 0)
      .run()

    await c.env.DB.prepare(`UPDATE sourced_products SET status = 'imported', store_connection_id = ? WHERE id = ?`)
      .bind(body.store_connection_id, id)
      .run()

    return c.json({ success: true, listing_id: result.meta.last_row_id })
  } catch (err: any) {
    if (String(err.message || '').includes('UNIQUE')) {
      return c.json({ error: 'This product is already listed on that store.' }, 409)
    }
    return c.json({ error: 'Failed to import' }, 500)
  }
})

export default api
