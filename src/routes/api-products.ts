import { Hono } from 'hono'
import { slugify } from '../lib/auth'
import {
  clamp,
  filterAndSortProducts,
  fsCommit,
  fsCreateDoc,
  fsDeleteDoc,
  fsGetDoc,
  fsUpdateDoc,
  generateNumericId,
  getEnrichedProductBySlug,
  getProductPriceTiers,
  getProductReviews,
  getSupplierByOwnerUid,
  invalidateCatalogCache,
  listActiveProducts,
  listCategories,
  listSuppliers,
  nonNeg,
  normalizeId,
  sanitizeDocId,
} from '../lib/firestore-data'
import type { AppBindings, AppVariables } from '../lib/middleware'

const api = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

// GET /api/products - list with filters, search, pagination
api.get('/', async (c) => {
  const [products, suppliers, categories] = await Promise.all([
    listActiveProducts(),
    listSuppliers(),
    listCategories(),
  ])

  const minPriceRaw = c.req.query('min_price')
  const maxPriceRaw = c.req.query('max_price')

  const result = filterAndSortProducts(products, suppliers, categories, {
    q: c.req.query('q'),
    category: c.req.query('category'),
    country: c.req.query('country'),
    minPrice: minPriceRaw ? parseFloat(minPriceRaw) : undefined,
    maxPrice: maxPriceRaw ? parseFloat(maxPriceRaw) : undefined,
    sort: c.req.query('sort') || 'relevance',
    dropship: c.req.query('dropship') === '1',
    featured: c.req.query('featured') === '1',
    supplierId: c.req.query('supplier_id'),
    page: parseInt(c.req.query('page') || '1', 10) || 1,
    limit: parseInt(c.req.query('limit') || '20', 10) || 20,
  })

  return c.json(result)
})

// GET /api/products/:slug - product detail
api.get('/:slug', async (c) => {
  const slug = c.req.param('slug')
  const product = await getEnrichedProductBySlug(slug)
  if (!product) return c.json({ error: 'Product not found' }, 404)

  const [tiers, reviews, allProducts] = await Promise.all([
    getProductPriceTiers(product.id),
    getProductReviews(product.id),
    listActiveProducts(),
  ])

  const related = allProducts
    .filter((p) => p.category_id === product.category_id && String(p.id) !== String(product.id) && p.status === 'active')
    .slice(0, 6)
    .map((p) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      main_image: p.main_image,
      price_min: p.price_min,
      price_max: p.price_max,
      currency: p.currency,
      rating: p.rating,
    }))

  return c.json({ product, tiers, reviews, related })
})

// POST /api/products - create (seller only)
api.post('/', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken || !['manufacturer', 'wholesaler'].includes(user.role)) {
    return c.json({ error: 'Seller account required' }, 403)
  }

  const supplier = await getSupplierByOwnerUid(user.uid, idToken)
  if (!supplier) return c.json({ error: 'Supplier profile not found' }, 404)

  const body = await c.req.json().catch(() => null)
  if (!body) return c.json({ error: 'Invalid body' }, 400)

  const {
    title,
    description,
    category_id,
    main_image,
    min_order_qty,
    unit,
    price_min,
    price_max,
    currency,
    dropship_available,
    price_tiers,
  } = body

  if (!title || price_min === undefined || price_min === null) {
    return c.json({ error: 'Title and price required' }, 400)
  }

  const existingProducts = await listActiveProducts()
  const existingSlugs = new Set(existingProducts.map((p) => p.slug))
  const baseSlug = sanitizeDocId(slugify(String(title))).slice(0, 100) || 'product'
  let slug = baseSlug
  let n = 1
  while (existingSlugs.has(slug)) {
    slug = `${baseSlug}-${n++}`
  }

  const productId = generateNumericId()
  const priceMinNum = nonNeg(price_min, 0)
  const priceMaxNum = price_max !== undefined && price_max !== '' ? nonNeg(price_max, priceMinNum) : priceMinNum

  const docData: Record<string, unknown> = {
    id: productId,
    supplierId: String(supplier.id),
    ownerUid: user.uid,
    title: clamp(title, 200),
    slug: sanitizeDocId(slug),
    description: clamp(description || '', 5000),
    mainImage: clamp(main_image || '', 1000),
    minOrderQty: Math.max(1, Math.floor(nonNeg(min_order_qty, 1))),
    unit: clamp(unit || 'piece', 40),
    priceMin: priceMinNum,
    priceMax: priceMaxNum,
    currency: clamp(currency || 'USD', 10),
    dropshipAvailable: Boolean(dropship_available),
    status: 'active',
  }
  if (category_id) docData.categoryId = sanitizeDocId(category_id)

  try {
    await fsCreateDoc(`products/${productId}`, docData, ['createdAt', 'updatedAt'], idToken)

    if (Array.isArray(price_tiers) && price_tiers.length > 0) {
      const tierWrites = price_tiers
        .filter((t: any) => t?.min_qty && t?.price !== undefined)
        .slice(0, 20)
        .map((t: any, idx: number) => {
          const td: Record<string, unknown> = {
            productId,
            minQty: Math.max(1, Math.floor(nonNeg(t.min_qty, 1))),
            price: nonNeg(t.price, 0),
          }
          if (t.max_qty) td.maxQty = Math.max(1, Math.floor(nonNeg(t.max_qty, 1)))
          return {
            type: 'create' as const,
            path: `products/${productId}/priceTiers/${idx + 1}`,
            data: td,
          }
        })
      if (tierWrites.length > 0) {
        await fsCommit(tierWrites, idToken)
      }
    }

    invalidateCatalogCache()
    return c.json({ success: true, id: normalizeId(productId), slug })
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to create product' }, 500)
  }
})

// PUT /api/products/:id - update (seller only, own product)
api.put('/:id', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken || !['manufacturer', 'wholesaler'].includes(user.role)) {
    return c.json({ error: 'Seller account required' }, 403)
  }
  const id = sanitizeDocId(c.req.param('id'))
  const existing = await fsGetDoc(`products/${id}`, idToken).catch(() => null)
  if (!existing || (existing.data.ownerUid !== user.uid && !user.is_admin)) {
    return c.json({ error: 'Product not found' }, 404)
  }

  const body = await c.req.json().catch(() => null)
  if (!body) return c.json({ error: 'Invalid body' }, 400)

  const patch: Record<string, unknown> = {}
  if (body.category_id !== undefined && body.category_id !== null && body.category_id !== '') {
    patch.categoryId = sanitizeDocId(body.category_id)
  }
  if (body.title !== undefined) patch.title = clamp(body.title, 200)
  if (body.description !== undefined) patch.description = clamp(body.description, 5000)
  if (body.main_image !== undefined) patch.mainImage = clamp(body.main_image, 1000)
  if (body.min_order_qty !== undefined) patch.minOrderQty = Math.max(1, Math.floor(nonNeg(body.min_order_qty, 1)))
  if (body.unit !== undefined) patch.unit = clamp(body.unit, 40)
  if (body.price_min !== undefined) patch.priceMin = nonNeg(body.price_min, 0)
  if (body.price_max !== undefined) patch.priceMax = nonNeg(body.price_max, 0)
  if (body.currency !== undefined) patch.currency = clamp(body.currency, 10)
  if (body.dropship_available !== undefined) patch.dropshipAvailable = Boolean(body.dropship_available)
  if (body.status !== undefined && ['active', 'draft', 'archived'].includes(body.status)) {
    patch.status = body.status
  }

  if (Object.keys(patch).length === 0) return c.json({ error: 'No fields to update' }, 400)

  try {
    await fsUpdateDoc(`products/${id}`, patch, ['updatedAt'], idToken)
    invalidateCatalogCache()
    return c.json({ success: true })
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to update product' }, 500)
  }
})

// DELETE /api/products/:id
api.delete('/:id', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken || !['manufacturer', 'wholesaler'].includes(user.role)) {
    return c.json({ error: 'Seller account required' }, 403)
  }
  const id = sanitizeDocId(c.req.param('id'))
  const existing = await fsGetDoc(`products/${id}`, idToken).catch(() => null)
  if (!existing || (existing.data.ownerUid !== user.uid && !user.is_admin)) {
    return c.json({ error: 'Product not found' }, 404)
  }

  await fsDeleteDoc(`products/${id}`, idToken)
  invalidateCatalogCache()
  return c.json({ success: true })
})

export default api
