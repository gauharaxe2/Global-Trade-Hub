import { Hono } from 'hono'

type Bindings = { DB: D1Database }
const api = new Hono<{ Bindings: Bindings }>()

// GET /api/listings - all listings for current user's products/stores
api.get('/', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)

  // Sellers see listings for their own products; buyers/dropshippers see listings for sourced products they imported
  const supplier = await c.env.DB.prepare('SELECT id FROM suppliers WHERE user_id = ?').bind(user.id).first()

  let sql: string
  let params: any[]
  if (supplier) {
    sql = `SELECT pl.*, p.title as product_title, p.main_image, sc.platform, sc.store_name
           FROM product_listings pl
           JOIN products p ON p.id = pl.product_id
           JOIN store_connections sc ON sc.id = pl.store_connection_id
           WHERE p.supplier_id = ? ORDER BY pl.created_at DESC`
    params = [supplier.id]
  } else {
    sql = `SELECT pl.*, p.title as product_title, p.main_image, sc.platform, sc.store_name
           FROM product_listings pl
           JOIN products p ON p.id = pl.product_id
           JOIN store_connections sc ON sc.id = pl.store_connection_id
           WHERE sc.user_id = ? ORDER BY pl.created_at DESC`
    params = [user.id]
  }

  const { results } = await c.env.DB.prepare(sql).bind(...params).all()
  return c.json({ listings: results })
})

// POST /api/listings - create a listing (link a product to a store connection), sync_status starts 'pending'
// body: { product_id, store_connection_id, listed_price? }
api.post('/', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)

  const body = await c.req.json().catch(() => null)
  if (!body || !body.product_id || !body.store_connection_id) {
    return c.json({ error: 'product_id and store_connection_id required' }, 400)
  }

  const store = await c.env.DB.prepare('SELECT id FROM store_connections WHERE id = ? AND user_id = ?')
    .bind(body.store_connection_id, user.id)
    .first()
  if (!store) return c.json({ error: 'Store connection not found' }, 404)

  const product = await c.env.DB.prepare('SELECT id, price_min FROM products WHERE id = ?').bind(body.product_id).first()
  if (!product) return c.json({ error: 'Product not found' }, 404)

  try {
    const result = await c.env.DB.prepare(
      `INSERT INTO product_listings (product_id, store_connection_id, listed_price, sync_status) VALUES (?, ?, ?, 'pending')`
    )
      .bind(body.product_id, body.store_connection_id, body.listed_price || product.price_min)
      .run()
    return c.json({ success: true, id: result.meta.last_row_id })
  } catch (err: any) {
    if (String(err.message || '').includes('UNIQUE')) {
      return c.json({ error: 'This product is already listed on that store.' }, 409)
    }
    return c.json({ error: 'Failed to create listing' }, 500)
  }
})

// DELETE /api/listings/:id
api.delete('/:id', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)
  const id = parseInt(c.req.param('id'))

  const listing = await c.env.DB.prepare(
    `SELECT pl.id FROM product_listings pl JOIN store_connections sc ON sc.id = pl.store_connection_id WHERE pl.id = ? AND sc.user_id = ?`
  )
    .bind(id, user.id)
    .first()
  if (!listing) return c.json({ error: 'Listing not found' }, 404)

  await c.env.DB.prepare('DELETE FROM product_listings WHERE id = ?').bind(id).run()
  return c.json({ success: true })
})

export default api
