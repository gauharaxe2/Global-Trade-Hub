import { Hono } from 'hono'
import { slugify } from '../lib/auth'

type Bindings = { DB: D1Database }
const api = new Hono<{ Bindings: Bindings }>()

// GET /api/products - list with filters, search, pagination
api.get('/', async (c) => {
  const q = c.req.query('q')?.trim()
  const category = c.req.query('category')
  const country = c.req.query('country')
  const minPrice = c.req.query('min_price')
  const maxPrice = c.req.query('max_price')
  const sort = c.req.query('sort') || 'relevance'
  const dropship = c.req.query('dropship')
  const featured = c.req.query('featured')
  const supplierId = c.req.query('supplier_id')
  const page = parseInt(c.req.query('page') || '1')
  const limit = Math.min(parseInt(c.req.query('limit') || '20'), 60)
  const offset = (page - 1) * limit

  let where: string[] = [`p.status = 'active'`]
  const params: any[] = []

  if (q) {
    where.push(`(p.title LIKE ? OR p.description LIKE ?)`)
    params.push(`%${q}%`, `%${q}%`)
  }
  if (category) {
    where.push(`c.slug = ?`)
    params.push(category)
  }
  if (country) {
    where.push(`s.country = ?`)
    params.push(country)
  }
  if (minPrice) {
    where.push(`p.price_min >= ?`)
    params.push(parseFloat(minPrice))
  }
  if (maxPrice) {
    where.push(`p.price_min <= ?`)
    params.push(parseFloat(maxPrice))
  }
  if (dropship === '1') {
    where.push(`p.dropship_available = 1`)
  }
  if (featured === '1') {
    where.push(`p.featured = 1`)
  }
  if (supplierId) {
    where.push(`p.supplier_id = ?`)
    params.push(parseInt(supplierId))
  }

  let orderBy = 'p.created_at DESC'
  if (sort === 'price_asc') orderBy = 'p.price_min ASC'
  else if (sort === 'price_desc') orderBy = 'p.price_min DESC'
  else if (sort === 'rating') orderBy = 'p.rating DESC'
  else if (sort === 'popular') orderBy = 'p.total_orders DESC'
  else if (sort === 'newest') orderBy = 'p.created_at DESC'

  const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : ''

  const countSql = `
    SELECT COUNT(*) as total FROM products p
    JOIN suppliers s ON s.id = p.supplier_id
    LEFT JOIN categories c ON c.id = p.category_id
    ${whereClause}`
  const countRes = await c.env.DB.prepare(countSql).bind(...params).first()
  const total = (countRes?.total as number) || 0

  const sql = `
    SELECT p.id, p.title, p.slug, p.main_image, p.price_min, p.price_max, p.currency,
           p.min_order_qty, p.unit, p.rating, p.total_reviews, p.total_orders, p.dropship_available, p.featured,
           s.id as supplier_id, s.company_name as supplier_name, s.country as supplier_country,
           s.verified_badge, s.gold_supplier, c.name as category_name, c.slug as category_slug
    FROM products p
    JOIN suppliers s ON s.id = p.supplier_id
    LEFT JOIN categories c ON c.id = p.category_id
    ${whereClause}
    ORDER BY ${orderBy}
    LIMIT ? OFFSET ?`
  const { results } = await c.env.DB.prepare(sql).bind(...params, limit, offset).all()

  return c.json({ products: results, total, page, limit, total_pages: Math.ceil(total / limit) })
})

// GET /api/products/:slug - product detail
api.get('/:slug', async (c) => {
  const slug = c.req.param('slug')
  const product = await c.env.DB.prepare(
    `SELECT p.*, s.company_name as supplier_name, s.slug as supplier_slug, s.country as supplier_country,
            s.verified_badge, s.gold_supplier, s.response_rate, s.response_time, s.rating as supplier_rating,
            s.total_transactions, s.logo_url as supplier_logo, s.year_established, s.business_type,
            c.name as category_name, c.slug as category_slug
     FROM products p
     JOIN suppliers s ON s.id = p.supplier_id
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.slug = ?`
  )
    .bind(slug)
    .first()

  if (!product) return c.json({ error: 'Product not found' }, 404)

  const tiers = await c.env.DB.prepare(
    `SELECT min_qty, max_qty, price FROM product_price_tiers WHERE product_id = ? ORDER BY min_qty ASC`
  )
    .bind(product.id)
    .all()

  const reviews = await c.env.DB.prepare(
    `SELECT r.rating, r.comment, r.created_at, u.full_name, u.company_name
     FROM reviews r JOIN users u ON u.id = r.user_id
     WHERE r.product_id = ? ORDER BY r.created_at DESC LIMIT 10`
  )
    .bind(product.id)
    .all()

  const related = await c.env.DB.prepare(
    `SELECT id, title, slug, main_image, price_min, price_max, currency, rating
     FROM products WHERE category_id = ? AND id != ? AND status = 'active' LIMIT 6`
  )
    .bind(product.category_id, product.id)
    .all()

  await c.env.DB.prepare('UPDATE products SET views = views + 1 WHERE id = ?').bind(product.id).run()

  return c.json({ product, tiers: tiers.results, reviews: reviews.results, related: related.results })
})

// POST /api/products - create (seller only)
api.post('/', async (c) => {
  const user = c.get('user')
  if (!user || !['manufacturer', 'wholesaler'].includes(user.role)) {
    return c.json({ error: 'Seller account required' }, 403)
  }

  const supplier = await c.env.DB.prepare('SELECT id FROM suppliers WHERE user_id = ?').bind(user.id).first()
  if (!supplier) return c.json({ error: 'Supplier profile not found' }, 404)

  const body = await c.req.json().catch(() => null)
  if (!body) return c.json({ error: 'Invalid body' }, 400)

  const {
    title, description, category_id, main_image, images, min_order_qty, unit,
    price_min, price_max, currency, supply_ability, origin_country, model_number,
    dropship_available, price_tiers
  } = body

  if (!title || !price_min) return c.json({ error: 'Title and price required' }, 400)

  const baseSlug = slugify(title)
  let slug = baseSlug
  let n = 1
  while (await c.env.DB.prepare('SELECT id FROM products WHERE slug = ?').bind(slug).first()) {
    slug = `${baseSlug}-${n++}`
  }

  const result = await c.env.DB.prepare(
    `INSERT INTO products (supplier_id, category_id, title, slug, description, main_image, images,
      min_order_qty, unit, price_min, price_max, currency, supply_ability, origin_country, model_number, dropship_available)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      supplier.id, category_id || null, title, slug, description || '', main_image || '',
      JSON.stringify(images || []), min_order_qty || 1, unit || 'piece',
      price_min, price_max || price_min, currency || 'USD',
      supply_ability || '', origin_country || '', model_number || '',
      dropship_available ? 1 : 0
    )
    .run()

  const productId = result.meta.last_row_id as number

  if (Array.isArray(price_tiers)) {
    for (const t of price_tiers) {
      if (t.min_qty && t.price) {
        await c.env.DB.prepare(
          `INSERT INTO product_price_tiers (product_id, min_qty, max_qty, price) VALUES (?, ?, ?, ?)`
        )
          .bind(productId, t.min_qty, t.max_qty || null, t.price)
          .run()
      }
    }
  }

  return c.json({ success: true, id: productId, slug })
})

// PUT /api/products/:id - update (seller only, own product)
api.put('/:id', async (c) => {
  const user = c.get('user')
  if (!user || !['manufacturer', 'wholesaler'].includes(user.role)) {
    return c.json({ error: 'Seller account required' }, 403)
  }
  const id = parseInt(c.req.param('id'))
  const supplier = await c.env.DB.prepare('SELECT id FROM suppliers WHERE user_id = ?').bind(user.id).first()
  if (!supplier) return c.json({ error: 'Supplier not found' }, 404)

  const product = await c.env.DB.prepare('SELECT * FROM products WHERE id = ? AND supplier_id = ?').bind(id, supplier.id).first()
  if (!product) return c.json({ error: 'Product not found' }, 404)

  const body = await c.req.json().catch(() => null)
  if (!body) return c.json({ error: 'Invalid body' }, 400)

  const fields = ['title', 'description', 'category_id', 'main_image', 'min_order_qty', 'unit',
    'price_min', 'price_max', 'currency', 'supply_ability', 'origin_country', 'model_number',
    'dropship_available', 'status']
  const updates: string[] = []
  const values: any[] = []
  for (const f of fields) {
    if (body[f] !== undefined) {
      updates.push(`${f} = ?`)
      values.push(body[f])
    }
  }
  if (updates.length === 0) return c.json({ error: 'No fields to update' }, 400)
  updates.push(`updated_at = CURRENT_TIMESTAMP`)
  values.push(id)

  await c.env.DB.prepare(`UPDATE products SET ${updates.join(', ')} WHERE id = ?`).bind(...values).run()
  return c.json({ success: true })
})

// DELETE /api/products/:id
api.delete('/:id', async (c) => {
  const user = c.get('user')
  if (!user || !['manufacturer', 'wholesaler'].includes(user.role)) {
    return c.json({ error: 'Seller account required' }, 403)
  }
  const id = parseInt(c.req.param('id'))
  const supplier = await c.env.DB.prepare('SELECT id FROM suppliers WHERE user_id = ?').bind(user.id).first()
  if (!supplier) return c.json({ error: 'Supplier not found' }, 404)

  await c.env.DB.prepare('DELETE FROM products WHERE id = ? AND supplier_id = ?').bind(id, supplier.id).run()
  return c.json({ success: true })
})

export default api
