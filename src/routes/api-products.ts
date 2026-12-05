import { Hono } from 'hono'
import { slugify } from '../lib/auth'
import {
  clamp,
  ensureSupplierForUser,
  filterAndSortProducts,
  fsCommit,
  fsCreateDoc,
  fsDeleteDoc,
  fsGetDoc,
  fsRunQuery,
  fsUpdateDoc,
  generateNumericId,
  getEnrichedProductBySlug,
  getProductPriceTiers,
  getProductReviews,
  invalidateCatalogCache,
  listActiveProducts,
  listCategories,
  listSuppliers,
  nonNeg,
  normalizeId,
  sanitizeDocId,
} from '../lib/firestore-data'
import {
  calculateListingPricing,
  optimizeListingCopy,
  scoreProductListing,
  type MarkupType,
  type OptimizationPlatform,
} from '../lib/listing-optimizer'
import type { AppBindings, AppVariables } from '../lib/middleware'
import type { FsCommitWrite } from '../lib/firestore-rest'

const LISTING_ROLES = ['manufacturer', 'wholesaler', 'dropshipper']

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

// POST /api/products/optimize - deterministic SEO title/description/tags optimizer, quality score & pricing calc
api.post('/optimize', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)

  const body = await c.req.json().catch(() => null)
  if (!body) return c.json({ error: 'Invalid body' }, 400)

  const categories = await listCategories()
  const cat = body.category_id
    ? categories.find((x) => String(x.id) === String(body.category_id))
    : undefined

  const platform = (body.platform || 'hub') as OptimizationPlatform
  const optimized = optimizeListingCopy({
    title: String(body.title || ''),
    description: body.description ? String(body.description) : undefined,
    categoryName: body.category_name || cat?.name,
    originCountry: body.origin_country,
    unit: body.unit,
    minOrderQty: body.min_order_qty ? Number(body.min_order_qty) : 1,
    modelNumber: body.model_number,
    supplyAbility: body.supply_ability,
    tags: Array.isArray(body.tags) ? body.tags.join(', ') : body.tags,
    dropshipAvailable: Boolean(body.dropship_available),
    role: user.role,
    platform,
  })

  const quality = scoreProductListing({
    title: optimized.title,
    description: optimized.description,
    mainImage: body.main_image,
    priceMin: Number(body.price_min ?? 0),
    priceMax: Number(body.price_max ?? 0),
    minOrderQty: Number(body.min_order_qty ?? 1),
    categoryId: body.category_id,
    modelNumber: body.model_number,
    originCountry: body.origin_country,
    supplyAbility: body.supply_ability,
    tags: optimized.tags.join(', '),
    priceTiersCount: Array.isArray(body.price_tiers) ? body.price_tiers.length : Number(body.price_tiers_count ?? 0),
    dropshipAvailable: Boolean(body.dropship_available),
  })

  const pricing =
    body.cost !== undefined
      ? calculateListingPricing({
          cost: Number(body.cost || 0),
          markupType: (body.markup_type || 'percent') as MarkupType,
          markupValue: Number(body.markup_value ?? 35),
          shippingCost: Number(body.shipping_cost || 0),
          platform,
          roundTo99: Boolean(body.round_to_99),
        })
      : undefined

  return c.json({ optimized, quality, pricing })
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

// POST /api/products - create (manufacturer, wholesaler, or dropshipper)
api.post('/', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken || !LISTING_ROLES.includes(user.role)) {
    return c.json({ error: 'Manufacturer, supplier, or dropshipper account required' }, 403)
  }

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
    model_number,
    origin_country,
    supply_ability,
    tags,
    status,
    price_tiers,
  } = body

  if (!title || price_min === undefined || price_min === null || String(title).trim() === '') {
    return c.json({ error: 'Title and price required' }, 400)
  }

  let supplier
  try {
    supplier = await ensureSupplierForUser(user, idToken)
  } catch (err: any) {
    return c.json({ error: err?.message || 'Could not initialize seller storefront' }, 500)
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
  const priceMaxNum =
    price_max !== undefined && price_max !== '' && price_max !== null
      ? Math.max(priceMinNum, nonNeg(price_max, priceMinNum))
      : priceMinNum
  const normalizedTags = Array.isArray(tags) ? tags.join(', ') : String(tags || '')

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
    dropshipAvailable: dropship_available !== undefined ? Boolean(dropship_available) : user.role === 'dropshipper',
    status: status === 'draft' || status === 'archived' ? status : 'active',
  }
  if (category_id) docData.categoryId = sanitizeDocId(category_id)
  if (model_number && String(model_number).trim()) docData.modelNumber = clamp(model_number, 80)
  if (origin_country && String(origin_country).trim()) docData.originCountry = clamp(origin_country, 80)
  if (supply_ability && String(supply_ability).trim()) docData.supplyAbility = clamp(supply_ability, 120)
  if (normalizedTags.trim()) docData.tags = clamp(normalizedTags, 400)

  try {
    await fsCreateDoc(`products/${productId}`, docData, ['createdAt', 'updatedAt'], idToken)

    if (Array.isArray(price_tiers) && price_tiers.length > 0) {
      const tierWrites: FsCommitWrite[] = price_tiers
        .filter((t: any) => t?.min_qty && t?.price !== undefined && t?.price !== '')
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

// PUT /api/products/:id - update (own product)
api.put('/:id', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken || !LISTING_ROLES.includes(user.role)) {
    return c.json({ error: 'Manufacturer, supplier, or dropshipper account required' }, 403)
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
  if (body.model_number !== undefined) patch.modelNumber = clamp(body.model_number || '', 80)
  if (body.origin_country !== undefined) patch.originCountry = clamp(body.origin_country || '', 80)
  if (body.supply_ability !== undefined) patch.supplyAbility = clamp(body.supply_ability || '', 120)
  if (body.tags !== undefined) {
    const normalizedTags = Array.isArray(body.tags) ? body.tags.join(', ') : String(body.tags || '')
    patch.tags = clamp(normalizedTags, 400)
  }
  if (body.status !== undefined && ['active', 'draft', 'archived'].includes(body.status)) {
    patch.status = body.status
  }

  if (Object.keys(patch).length === 0 && !Array.isArray(body.price_tiers)) {
    return c.json({ error: 'No fields to update' }, 400)
  }

  try {
    if (Object.keys(patch).length > 0) {
      await fsUpdateDoc(`products/${id}`, patch, ['updatedAt'], idToken)
    }

    if (Array.isArray(body.price_tiers)) {
      const existingTiers = await fsRunQuery({
        parentPath: `products/${id}`,
        collectionId: 'priceTiers',
        limit: 50,
        idToken,
      }).catch(() => [])
      const writes: FsCommitWrite[] = existingTiers.map((t) => ({
        type: 'delete' as const,
        path: `products/${id}/priceTiers/${t._id}`,
      }))
      const validTiers = body.price_tiers
        .filter((t: any) => t?.min_qty && t?.price !== undefined && t?.price !== '')
        .slice(0, 20)
      validTiers.forEach((t: any, idx: number) => {
        const td: Record<string, unknown> = {
          productId: id,
          minQty: Math.max(1, Math.floor(nonNeg(t.min_qty, 1))),
          price: nonNeg(t.price, 0),
        }
        if (t.max_qty) td.maxQty = Math.max(1, Math.floor(nonNeg(t.max_qty, 1)))
        writes.push({
          type: 'create' as const,
          path: `products/${id}/priceTiers/${idx + 1}`,
          data: td,
        })
      })
      if (writes.length > 0) {
        await fsCommit(writes, idToken)
      }
    }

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
  if (!user || !idToken || !LISTING_ROLES.includes(user.role)) {
    return c.json({ error: 'Manufacturer, supplier, or dropshipper account required' }, 403)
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
