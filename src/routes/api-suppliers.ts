import { Hono } from 'hono'

type Bindings = { DB: D1Database }
const api = new Hono<{ Bindings: Bindings }>()

// GET /api/suppliers - directory with filters
api.get('/', async (c) => {
  const q = c.req.query('q')?.trim()
  const country = c.req.query('country')
  const businessType = c.req.query('type')
  const verified = c.req.query('verified')
  const page = parseInt(c.req.query('page') || '1')
  const limit = Math.min(parseInt(c.req.query('limit') || '20'), 60)
  const offset = (page - 1) * limit

  let where: string[] = []
  const params: any[] = []
  if (q) {
    where.push(`(company_name LIKE ? OR main_products LIKE ?)`)
    params.push(`%${q}%`, `%${q}%`)
  }
  if (country) {
    where.push(`country = ?`)
    params.push(country)
  }
  if (businessType) {
    where.push(`business_type = ?`)
    params.push(businessType)
  }
  if (verified === '1') {
    where.push(`verified_badge = 1`)
  }
  const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : ''

  const countRes = await c.env.DB.prepare(`SELECT COUNT(*) as total FROM suppliers ${whereClause}`).bind(...params).first()
  const total = (countRes?.total as number) || 0

  const { results } = await c.env.DB.prepare(
    `SELECT id, company_name, slug, business_type, country, city, year_established, logo_url, banner_url,
            verified_badge, gold_supplier, response_rate, response_time, rating, total_reviews,
            total_transactions, main_products,
            (SELECT COUNT(*) FROM products WHERE supplier_id = suppliers.id AND status='active') as product_count
     FROM suppliers ${whereClause}
     ORDER BY gold_supplier DESC, rating DESC
     LIMIT ? OFFSET ?`
  )
    .bind(...params, limit, offset)
    .all()

  return c.json({ suppliers: results, total, page, limit, total_pages: Math.ceil(total / limit) })
})

// GET /api/suppliers/:slug
api.get('/:slug', async (c) => {
  const slug = c.req.param('slug')
  const supplier = await c.env.DB.prepare(`SELECT * FROM suppliers WHERE slug = ?`).bind(slug).first()
  if (!supplier) return c.json({ error: 'Supplier not found' }, 404)

  const { results: products } = await c.env.DB.prepare(
    `SELECT id, title, slug, main_image, price_min, price_max, currency, rating, total_reviews, min_order_qty, unit
     FROM products WHERE supplier_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 24`
  )
    .bind(supplier.id)
    .all()

  return c.json({ supplier, products })
})

export default api
