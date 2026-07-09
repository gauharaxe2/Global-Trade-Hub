import { Hono } from 'hono'

type Bindings = { DB: D1Database }
const api = new Hono<{ Bindings: Bindings }>()

// GET /api/dashboard/stats - seller dashboard stats
api.get('/stats', async (c) => {
  const user = c.get('user')
  if (!user || !['manufacturer', 'wholesaler'].includes(user.role)) {
    return c.json({ error: 'Seller account required' }, 403)
  }
  const supplier = await c.env.DB.prepare('SELECT * FROM suppliers WHERE user_id = ?').bind(user.id).first()
  if (!supplier) return c.json({ error: 'Supplier not found' }, 404)

  const productCount = await c.env.DB.prepare(`SELECT COUNT(*) as cnt FROM products WHERE supplier_id = ?`).bind(supplier.id).first()
  const orderStats = await c.env.DB.prepare(
    `SELECT COUNT(*) as total_orders, COALESCE(SUM(total_amount),0) as total_revenue,
            SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) as pending_orders,
            SUM(CASE WHEN status='delivered' THEN 1 ELSE 0 END) as delivered_orders
     FROM orders WHERE supplier_id = ?`
  )
    .bind(supplier.id)
    .first()

  const viewsRes = await c.env.DB.prepare(`SELECT COALESCE(SUM(views),0) as total_views FROM products WHERE supplier_id = ?`)
    .bind(supplier.id)
    .first()

  const { results: recentOrders } = await c.env.DB.prepare(
    `SELECT o.id, o.order_number, o.total_amount, o.status, o.created_at, u.full_name as buyer_name, u.company_name as buyer_company
     FROM orders o JOIN users u ON u.id = o.buyer_id WHERE o.supplier_id = ? ORDER BY o.created_at DESC LIMIT 8`
  )
    .bind(supplier.id)
    .all()

  const { results: topProducts } = await c.env.DB.prepare(
    `SELECT id, title, slug, main_image, price_min, total_orders, views, rating FROM products
     WHERE supplier_id = ? ORDER BY total_orders DESC LIMIT 5`
  )
    .bind(supplier.id)
    .all()

  // last 7 days sales trend (mocked bucket by day using created_at)
  const { results: salesTrend } = await c.env.DB.prepare(
    `SELECT date(created_at) as day, COUNT(*) as orders, COALESCE(SUM(total_amount),0) as revenue
     FROM orders WHERE supplier_id = ? GROUP BY date(created_at) ORDER BY day DESC LIMIT 14`
  )
    .bind(supplier.id)
    .all()

  return c.json({
    supplier,
    product_count: productCount?.cnt || 0,
    total_views: viewsRes?.total_views || 0,
    order_stats: orderStats,
    recent_orders: recentOrders,
    top_products: topProducts,
    sales_trend: salesTrend
  })
})

// GET /api/dashboard/products - seller's own products (for management)
api.get('/products', async (c) => {
  const user = c.get('user')
  if (!user || !['manufacturer', 'wholesaler'].includes(user.role)) {
    return c.json({ error: 'Seller account required' }, 403)
  }
  const supplier = await c.env.DB.prepare('SELECT id FROM suppliers WHERE user_id = ?').bind(user.id).first()
  if (!supplier) return c.json({ error: 'Supplier not found' }, 404)

  const { results } = await c.env.DB.prepare(
    `SELECT id, title, slug, main_image, price_min, price_max, currency, status, views, total_orders, rating, created_at
     FROM products WHERE supplier_id = ? ORDER BY created_at DESC`
  )
    .bind(supplier.id)
    .all()

  return c.json({ products: results })
})

// PUT /api/dashboard/supplier - update supplier profile
api.put('/supplier', async (c) => {
  const user = c.get('user')
  if (!user || !['manufacturer', 'wholesaler'].includes(user.role)) {
    return c.json({ error: 'Seller account required' }, 403)
  }
  const supplier = await c.env.DB.prepare('SELECT id FROM suppliers WHERE user_id = ?').bind(user.id).first()
  if (!supplier) return c.json({ error: 'Supplier not found' }, 404)

  const body = await c.req.json().catch(() => null)
  if (!body) return c.json({ error: 'Invalid body' }, 400)

  const fields = ['company_name', 'business_type', 'country', 'city', 'year_established', 'employees_range',
    'main_products', 'description', 'logo_url', 'banner_url', 'min_order_value']
  const updates: string[] = []
  const values: any[] = []
  for (const f of fields) {
    if (body[f] !== undefined) {
      updates.push(`${f} = ?`)
      values.push(body[f])
    }
  }
  if (!updates.length) return c.json({ error: 'No fields to update' }, 400)
  values.push(supplier.id)
  await c.env.DB.prepare(`UPDATE suppliers SET ${updates.join(', ')} WHERE id = ?`).bind(...values).run()
  return c.json({ success: true })
})

// GET /api/dashboard/buyer-stats - buyer/dropshipper dashboard
api.get('/buyer-stats', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)

  const orderStats = await c.env.DB.prepare(
    `SELECT COUNT(*) as total_orders, COALESCE(SUM(total_amount),0) as total_spent,
            SUM(CASE WHEN status IN ('pending','confirmed','processing','shipped') THEN 1 ELSE 0 END) as active_orders
     FROM orders WHERE buyer_id = ?`
  )
    .bind(user.id)
    .first()

  const rfqStats = await c.env.DB.prepare(
    `SELECT COUNT(*) as total_rfqs, SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) as open_rfqs
     FROM rfqs WHERE buyer_id = ?`
  )
    .bind(user.id)
    .first()

  const wishlistCount = await c.env.DB.prepare(`SELECT COUNT(*) as cnt FROM wishlist WHERE user_id = ?`).bind(user.id).first()

  const { results: recentOrders } = await c.env.DB.prepare(
    `SELECT o.id, o.order_number, o.total_amount, o.status, o.created_at, s.company_name as supplier_name
     FROM orders o JOIN suppliers s ON s.id = o.supplier_id WHERE o.buyer_id = ? ORDER BY o.created_at DESC LIMIT 8`
  )
    .bind(user.id)
    .all()

  return c.json({
    order_stats: orderStats,
    rfq_stats: rfqStats,
    wishlist_count: wishlistCount?.cnt || 0,
    recent_orders: recentOrders
  })
})

export default api
