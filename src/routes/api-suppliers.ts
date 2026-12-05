import { Hono } from 'hono'
import { getSupplierBySlug, listActiveProducts, listSuppliers } from '../lib/firestore-data'
import type { AppBindings, AppVariables } from '../lib/middleware'

const api = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

// GET /api/suppliers - directory with filters
api.get('/', async (c) => {
  const q = c.req.query('q')?.trim().toLowerCase()
  const country = c.req.query('country')
  const businessType = c.req.query('type')
  const verified = c.req.query('verified')
  const page = Math.max(1, parseInt(c.req.query('page') || '1', 10) || 1)
  const limit = Math.min(Math.max(1, parseInt(c.req.query('limit') || '20', 10) || 20), 60)
  const offset = (page - 1) * limit

  const [allSuppliers, allProducts] = await Promise.all([listSuppliers(), listActiveProducts()])
  const countBySupplier = new Map<string, number>()
  for (const p of allProducts) {
    const k = String(p.supplier_id)
    countBySupplier.set(k, (countBySupplier.get(k) || 0) + 1)
  }

  const filtered = allSuppliers
    .filter((s) => {
      if (q && !s.company_name.toLowerCase().includes(q) && !s.main_products.toLowerCase().includes(q)) {
        return false
      }
      if (country && s.country !== country) return false
      if (businessType && s.business_type !== businessType) return false
      if (verified === '1' && !s.verified_badge) return false
      return true
    })
    .sort((a, b) => b.gold_supplier - a.gold_supplier || b.rating - a.rating)
    .map((s) => ({
      ...s,
      product_count: countBySupplier.get(String(s.id)) || 0,
    }))

  const total = filtered.length
  const results = filtered.slice(offset, offset + limit)

  return c.json({ suppliers: results, total, page, limit, total_pages: Math.ceil(total / limit) })
})

// GET /api/suppliers/:slug
api.get('/:slug', async (c) => {
  const slug = c.req.param('slug')
  const supplier = await getSupplierBySlug(slug)
  if (!supplier) return c.json({ error: 'Supplier not found' }, 404)

  const allProducts = await listActiveProducts()
  const products = allProducts
    .filter((p) => String(p.supplier_id) === String(supplier.id) && p.status === 'active')
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 24)
    .map((p) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      main_image: p.main_image,
      price_min: p.price_min,
      price_max: p.price_max,
      currency: p.currency,
      rating: p.rating,
      total_reviews: p.total_reviews,
      min_order_qty: p.min_order_qty,
      unit: p.unit,
    }))

  return c.json({ supplier, products })
})

export default api
