import {
  fsCommit,
  fsCreateDoc,
  fsDeleteDoc,
  fsGetDoc,
  fsRunQuery,
  fsSetDoc,
  fsUpdateDoc,
  generateNumericId,
  sanitizeDocId,
  type FsCommitWrite,
} from './firestore-rest'
import {
  SEED_CATEGORIES,
  SEED_PRICE_TIERS,
  SEED_PRODUCTS,
  SEED_REVIEWS,
  SEED_RFQ_QUOTES,
  SEED_RFQS,
  SEED_SUPPLIERS,
  type SeedCategory,
  type SeedPriceTier,
  type SeedProduct,
  type SeedReview,
  type SeedRfq,
  type SeedRfqQuote,
  type SeedSupplier,
} from './catalog-seed'

// Small helper to normalize numeric vs string IDs so existing parseInt() frontends stay compatible
function normalizeId(id: string | number): number | string {
  const s = String(id).trim()
  if (/^\d+$/.test(s)) {
    const n = Number(s)
    if (Number.isSafeInteger(n)) return n
  }
  return s
}

function clamp(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen)
}

function nonNeg(val: unknown, fallback = 0): number {
  const n = Number(val)
  return Number.isFinite(n) && n >= 0 ? n : fallback
}

// Short TTL in-memory cache for public catalog reads to avoid excessive Firestore read units
const CATALOG_TTL_MS = 15_000
let catCache: { data: SeedCategory[]; at: number } | null = null
let supCache: { data: SeedSupplier[]; at: number } | null = null
let prodCache: { data: SeedProduct[]; at: number } | null = null

export function invalidateCatalogCache() {
  catCache = null
  supCache = null
  prodCache = null
}

const seedSupplierById = new Map(SEED_SUPPLIERS.map((s) => [String(s.id), s]))
const seedProductById = new Map(SEED_PRODUCTS.map((p) => [String(p.id), p]))

function mapFsCategory(docId: string, d: Record<string, any>): SeedCategory {
  return {
    id: Number(normalizeId(d.id ?? docId)),
    name: String(d.name || ''),
    slug: String(d.slug || docId),
    parent_id: d.parentId ? Number(normalizeId(d.parentId)) : null,
    icon: String(d.icon || 'fas fa-box'),
    image_url: null,
    sort_order: Number(d.sortOrder ?? 0),
  }
}

function mapFsSupplier(docId: string, d: Record<string, any>): SeedSupplier {
  const seed = seedSupplierById.get(docId)
  return {
    id: normalizeId(d.id ?? docId) as number,
    user_id: String(d.ownerUid || seed?.user_id || ''),
    company_name: String(d.companyName || seed?.company_name || ''),
    slug: String(d.slug || seed?.slug || docId),
    business_type:
      d.businessType === 'wholesaler'
        ? 'wholesaler'
        : d.businessType === 'dropshipper'
          ? 'dropshipper'
          : 'manufacturer',
    country: String(d.country || seed?.country || 'Global'),
    city: String(d.city ?? seed?.city ?? ''),
    year_established: Number(d.yearEstablished ?? seed?.year_established ?? new Date().getFullYear()),
    employees_range: String(d.employeesRange ?? seed?.employees_range ?? ''),
    main_products: String(d.mainProducts ?? seed?.main_products ?? ''),
    certifications: seed?.certifications || '[]',
    description: String(d.description ?? seed?.description ?? ''),
    logo_url: seed?.logo_url ?? null,
    banner_url: seed?.banner_url ?? null,
    verified_badge: d.verifiedBadge ? 1 : 0,
    gold_supplier: d.goldSupplier ? 1 : 0,
    response_rate: seed?.response_rate ?? 95,
    response_time: seed?.response_time ?? '<24h',
    rating: Number(d.rating ?? seed?.rating ?? 4.5),
    total_reviews: seed?.total_reviews ?? 0,
    total_transactions: seed?.total_transactions ?? 0,
    min_order_value: Number(d.minOrderValue ?? seed?.min_order_value ?? 0),
    created_at: String(d.createdAt || seed?.created_at || new Date().toISOString()),
  }
}

function mapFsProduct(docId: string, d: Record<string, any>): SeedProduct {
  const seed = seedProductById.get(docId)
  const mainImage = String(d.mainImage ?? seed?.main_image ?? '')
  return {
    id: normalizeId(d.id ?? docId) as number,
    supplier_id: normalizeId(d.supplierId ?? seed?.supplier_id ?? 0) as number,
    owner_uid: String(d.ownerUid || seed?.owner_uid || ''),
    category_id: d.categoryId ? (normalizeId(d.categoryId) as number) : (seed?.category_id ?? null),
    title: String(d.title || seed?.title || ''),
    slug: String(d.slug || seed?.slug || docId),
    description: String(d.description ?? seed?.description ?? ''),
    main_image: mainImage,
    images: seed?.images || (mainImage ? JSON.stringify([mainImage]) : '[]'),
    min_order_qty: Number(d.minOrderQty ?? seed?.min_order_qty ?? 1),
    unit: String(d.unit ?? seed?.unit ?? 'piece'),
    price_min: Number(d.priceMin ?? seed?.price_min ?? 0),
    price_max: Number(d.priceMax ?? seed?.price_max ?? d.priceMin ?? 0),
    currency: String(d.currency ?? seed?.currency ?? 'USD'),
    supply_ability: String(d.supplyAbility ?? seed?.supply_ability ?? ''),
    origin_country: String(d.originCountry ?? seed?.origin_country ?? ''),
    model_number: String(d.modelNumber ?? seed?.model_number ?? ''),
    tags: String(d.tags ?? seed?.tags ?? ''),
    dropship_available: d.dropshipAvailable === false ? 0 : d.dropshipAvailable === true ? 1 : (seed?.dropship_available ?? 1),
    status: (d.status as 'active' | 'draft' | 'archived') || 'active',
    views: seed?.views ?? 0,
    total_orders: seed?.total_orders ?? 0,
    rating: seed?.rating ?? 4.5,
    total_reviews: seed?.total_reviews ?? 0,
    featured: seed?.featured ?? 0,
    created_at: String(d.createdAt || seed?.created_at || new Date().toISOString()),
    updated_at: String(d.updatedAt || seed?.updated_at || new Date().toISOString()),
  }
}

export async function listCategories(): Promise<SeedCategory[]> {
  if (catCache && Date.now() - catCache.at < CATALOG_TTL_MS) return catCache.data
  try {
    const docs = await fsRunQuery({ collectionId: 'categories', limit: 200 })
    const merged = new Map<string, SeedCategory>()
    for (const c of SEED_CATEGORIES) merged.set(String(c.id), c)
    for (const doc of docs) merged.set(doc._id, mapFsCategory(doc._id, doc.data))
    const list = Array.from(merged.values()).sort((a, b) => {
      const pa = a.parent_id === null ? 0 : 1
      const pb = b.parent_id === null ? 0 : 1
      if (pa !== pb) return pa - pb
      if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order
      return a.name.localeCompare(b.name)
    })
    catCache = { data: list, at: Date.now() }
    return list
  } catch {
    return [...SEED_CATEGORIES]
  }
}

export async function listSuppliers(): Promise<SeedSupplier[]> {
  if (supCache && Date.now() - supCache.at < CATALOG_TTL_MS) return supCache.data
  try {
    const docs = await fsRunQuery({ collectionId: 'suppliers', limit: 300 })
    const merged = new Map<string, SeedSupplier>()
    for (const s of SEED_SUPPLIERS) merged.set(String(s.id), s)
    for (const doc of docs) merged.set(doc._id, mapFsSupplier(doc._id, doc.data))
    const list = Array.from(merged.values())
    supCache = { data: list, at: Date.now() }
    return list
  } catch {
    return [...SEED_SUPPLIERS]
  }
}

export async function listActiveProducts(): Promise<SeedProduct[]> {
  if (prodCache && Date.now() - prodCache.at < CATALOG_TTL_MS) return prodCache.data
  try {
    const docs = await fsRunQuery({
      collectionId: 'products',
      where: [{ field: 'status', op: 'EQUAL', value: 'active' }],
      limit: 500,
    })
    const merged = new Map<string, SeedProduct>()
    for (const p of SEED_PRODUCTS) merged.set(String(p.id), p)
    for (const doc of docs) merged.set(doc._id, mapFsProduct(doc._id, doc.data))
    const list = Array.from(merged.values()).filter((p) => p.status === 'active')
    prodCache = { data: list, at: Date.now() }
    return list
  } catch {
    return [...SEED_PRODUCTS]
  }
}

export async function listProductsByOwner(ownerUid: string, idToken: string): Promise<SeedProduct[]> {
  const docs = await fsRunQuery({
    collectionId: 'products',
    where: [{ field: 'ownerUid', op: 'EQUAL', value: ownerUid }],
    limit: 300,
    idToken,
  })
  return docs
    .map((doc) => mapFsProduct(doc._id, doc.data))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export async function getSupplierByOwnerUid(ownerUid: string, idToken?: string): Promise<SeedSupplier | null> {
  const docs = await fsRunQuery({
    collectionId: 'suppliers',
    where: [{ field: 'ownerUid', op: 'EQUAL', value: ownerUid }],
    limit: 1,
    idToken,
  })
  if (!docs.length) return null
  return mapFsSupplier(docs[0]._id, docs[0].data)
}

export async function ensureSupplierForUser(
  user: { uid: string; full_name?: string; company_name?: string | null; role: string; country?: string | null },
  idToken: string
): Promise<SeedSupplier> {
  const existing = await getSupplierByOwnerUid(user.uid, idToken)
  if (existing) return existing

  const supplierId = generateNumericId()
  const rawName = (user.company_name || user.full_name || `Merchant ${user.uid.slice(0, 6)}`).trim()
  const companyName = clamp(rawName, 160) || 'Global Merchant'
  const baseSlug =
    companyName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80) || 'store'
  const slug = sanitizeDocId(`${baseSlug}-${supplierId.slice(-5)}`)
  const businessType =
    user.role === 'manufacturer'
      ? 'manufacturer'
      : user.role === 'dropshipper'
        ? 'dropshipper'
        : 'wholesaler'

  const docData: Record<string, unknown> = {
    id: supplierId,
    ownerUid: user.uid,
    companyName,
    slug,
    businessType,
    country: clamp(user.country || 'Global', 80) || 'Global',
    verifiedBadge: false,
    goldSupplier: false,
    rating: 5.0,
    minOrderValue: 0,
  }

  await fsCreateDoc(`suppliers/${supplierId}`, docData, ['createdAt', 'updatedAt'], idToken)
  invalidateCatalogCache()
  return mapFsSupplier(supplierId, {
    ...docData,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  })
}

export async function getSupplierById(supplierId: string | number): Promise<SeedSupplier | null> {
  const clean = sanitizeDocId(supplierId)
  if (!clean) return null
  const all = await listSuppliers()
  return all.find((s) => String(s.id) === clean) || null
}

export async function getSupplierBySlug(slug: string): Promise<SeedSupplier | null> {
  const all = await listSuppliers()
  return all.find((s) => s.slug === slug) || null
}

export async function getProductById(productId: string | number, idToken?: string): Promise<SeedProduct | null> {
  const clean = sanitizeDocId(productId)
  if (!clean) return null
  const active = await listActiveProducts()
  const found = active.find((p) => String(p.id) === clean)
  if (found) return found
  if (idToken) {
    try {
      const doc = await fsGetDoc(`products/${clean}`, idToken)
      if (doc) return mapFsProduct(doc._id, doc.data)
    } catch {
      return null
    }
  }
  return null
}

export async function getProductBySlug(slug: string): Promise<SeedProduct | null> {
  const active = await listActiveProducts()
  return active.find((p) => p.slug === slug) || null
}

export async function getProductPriceTiers(productId: string | number): Promise<SeedPriceTier[]> {
  const clean = sanitizeDocId(productId)
  if (!clean) return []
  try {
    const docs = await fsRunQuery({
      parentPath: `products/${clean}`,
      collectionId: 'priceTiers',
      limit: 50,
    })
    if (docs.length > 0) {
      return docs
        .map((d) => ({
          id: normalizeId(d._id) as number,
          product_id: normalizeId(clean) as number,
          min_qty: Number(d.data.minQty ?? 1),
          max_qty: d.data.maxQty != null ? Number(d.data.maxQty) : null,
          price: Number(d.data.price ?? 0),
        }))
        .sort((a, b) => a.min_qty - b.min_qty)
    }
  } catch {
    // fallback to seed tiers
  }
  return SEED_PRICE_TIERS.filter((t) => String(t.product_id) === clean).sort((a, b) => a.min_qty - b.min_qty)
}

export async function getProductReviews(productId: string | number): Promise<SeedReview[]> {
  const clean = sanitizeDocId(productId)
  if (!clean) return []
  try {
    const docs = await fsRunQuery({
      parentPath: `products/${clean}`,
      collectionId: 'reviews',
      limit: 20,
    })
    if (docs.length > 0) {
      return docs
        .map((d) => ({
          id: normalizeId(d._id) as number,
          product_id: normalizeId(clean) as number,
          author_uid: String(d.data.authorUid || ''),
          full_name: String(d.data.authorName || 'Verified Buyer'),
          company_name: String(d.data.authorName || 'Verified Buyer'),
          rating: Number(d.data.rating ?? 5),
          comment: String(d.data.comment || ''),
          created_at: String(d.data.createdAt || new Date().toISOString()),
        }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
    }
  } catch {
    // fallback to seed reviews
  }
  return SEED_REVIEWS.filter((r) => String(r.product_id) === clean)
}

// ---- Filtering / Enrichment helpers (pure logic, unit-testable) ----

export interface ProductQueryParams {
  q?: string
  category?: string
  country?: string
  minPrice?: number
  maxPrice?: number
  sort?: string
  dropship?: boolean
  featured?: boolean
  supplierId?: string
  page?: number
  limit?: number
}

export function filterAndSortProducts(
  products: SeedProduct[],
  suppliers: SeedSupplier[],
  categories: SeedCategory[],
  params: ProductQueryParams
) {
  const supplierMap = new Map(suppliers.map((s) => [String(s.id), s]))
  const categoryMap = new Map(categories.map((c) => [String(c.id), c]))
  const categorySlugById = new Map(categories.map((c) => [String(c.id), c.slug]))

  const qLower = params.q?.trim().toLowerCase()
  const targetCatSlug = params.category?.trim()
  const matchingCatIds = new Set<string>()
  if (targetCatSlug) {
    const matched = categories.find((c) => c.slug === targetCatSlug)
    if (matched) {
      matchingCatIds.add(String(matched.id))
      for (const child of categories) {
        if (child.parent_id !== null && String(child.parent_id) === String(matched.id)) {
          matchingCatIds.add(String(child.id))
        }
      }
    }
  }

  const enriched = products
    .filter((p) => p.status === 'active')
    .map((p) => {
      const s = supplierMap.get(String(p.supplier_id))
      const c = p.category_id != null ? categoryMap.get(String(p.category_id)) : undefined
      return {
        ...p,
        supplier_name: s?.company_name || 'Global Supplier',
        supplier_slug: s?.slug || '',
        supplier_country: s?.country || p.origin_country || 'Global',
        verified_badge: s?.verified_badge ?? 0,
        gold_supplier: s?.gold_supplier ?? 0,
        category_name: c?.name || null,
        category_slug: c?.slug || (p.category_id != null ? categorySlugById.get(String(p.category_id)) || null : null),
      }
    })
    .filter((p) => {
      if (qLower && !p.title.toLowerCase().includes(qLower) && !p.description.toLowerCase().includes(qLower)) {
        return false
      }
      if (targetCatSlug) {
        if (!p.category_id || !matchingCatIds.has(String(p.category_id))) return false
      }
      if (params.country && p.supplier_country !== params.country) return false
      if (params.minPrice !== undefined && Number.isFinite(params.minPrice) && p.price_min < params.minPrice) return false
      if (params.maxPrice !== undefined && Number.isFinite(params.maxPrice) && p.price_min > params.maxPrice) return false
      if (params.dropship && !p.dropship_available) return false
      if (params.featured && !p.featured) return false
      if (params.supplierId && String(p.supplier_id) !== String(params.supplierId)) return false
      return true
    })

  const sort = params.sort || 'relevance'
  enriched.sort((a, b) => {
    if (sort === 'price_asc') return a.price_min - b.price_min
    if (sort === 'price_desc') return b.price_min - a.price_min
    if (sort === 'rating') return b.rating - a.rating
    if (sort === 'popular') return b.total_orders - a.total_orders
    return b.created_at.localeCompare(a.created_at) || Number(b.id) - Number(a.id)
  })

  const page = Math.max(1, params.page || 1)
  const limit = Math.min(Math.max(1, params.limit || 20), 60)
  const total = enriched.length
  const offset = (page - 1) * limit
  return {
    products: enriched.slice(offset, offset + limit),
    total,
    page,
    limit,
    total_pages: Math.ceil(total / limit),
  }
}

export async function getEnrichedProductBySlug(slug: string) {
  const [product, suppliers, categories] = await Promise.all([
    getProductBySlug(slug),
    listSuppliers(),
    listCategories(),
  ])
  if (!product) return null
  const supplier = suppliers.find((s) => String(s.id) === String(product.supplier_id))
  const category = product.category_id != null ? categories.find((c) => String(c.id) === String(product.category_id)) : undefined
  return {
    ...product,
    supplier_name: supplier?.company_name || 'Global Supplier',
    supplier_slug: supplier?.slug || '',
    supplier_country: supplier?.country || product.origin_country || 'Global',
    verified_badge: supplier?.verified_badge ?? 0,
    gold_supplier: supplier?.gold_supplier ?? 0,
    response_rate: supplier?.response_rate ?? 95,
    response_time: supplier?.response_time ?? '<24h',
    supplier_rating: supplier?.rating ?? 4.5,
    total_transactions: supplier?.total_transactions ?? 0,
    supplier_logo: supplier?.logo_url ?? null,
    year_established: supplier?.year_established ?? null,
    business_type: supplier?.business_type || 'manufacturer',
    category_name: category?.name || null,
    category_slug: category?.slug || null,
  }
}

// ---- RFQs ----

export async function listOpenRfqs(): Promise<SeedRfq[]> {
  const merged = new Map<string, SeedRfq>()
  for (const r of SEED_RFQS) merged.set(String(r.id), r)
  try {
    const docs = await fsRunQuery({
      collectionId: 'rfqs',
      where: [{ field: 'status', op: 'EQUAL', value: 'open' }],
      limit: 200,
    })
    for (const d of docs) {
      const seed = SEED_RFQS.find((r) => String(r.id) === d._id)
      let buyerName = seed?.buyer_name || 'Verified Buyer'
      let buyerCompany = seed?.buyer_company || 'Global Buyer'
      let buyerCountry = seed?.buyer_country || String(d.data.destinationCountry || 'Global')
      if (!seed && d.data.buyerUid) {
        const prof = await fsGetDoc(`userProfiles/${d.data.buyerUid}`).catch(() => null)
        if (prof) {
          buyerName = String(prof.data.fullName || buyerName)
          buyerCompany = String(prof.data.companyName || buyerName)
          buyerCountry = String(prof.data.country || buyerCountry)
        }
      }
      merged.set(d._id, {
        id: normalizeId(d.data.id ?? d._id) as number,
        buyer_id: String(d.data.buyerUid || ''),
        buyer_name: buyerName,
        buyer_company: buyerCompany,
        buyer_country: buyerCountry,
        title: String(d.data.title || ''),
        category_id: d.data.categoryId ? (normalizeId(d.data.categoryId) as number) : null,
        description: String(d.data.description || ''),
        quantity: Number(d.data.quantity ?? 1),
        unit: String(d.data.unit || 'piece'),
        target_price: d.data.targetPrice != null ? Number(d.data.targetPrice) : null,
        budget_max: d.data.budgetMax != null ? Number(d.data.budgetMax) : null,
        destination_country: String(d.data.destinationCountry || ''),
        deadline: seed?.deadline || null,
        status: (d.data.status as 'open' | 'closed' | 'awarded') || 'open',
        quotes_count: Number(d.data.quotesCount ?? seed?.quotes_count ?? 0),
        created_at: String(d.data.createdAt || seed?.created_at || new Date().toISOString()),
      })
    }
  } catch {
    // use seed list
  }
  return Array.from(merged.values()).sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export async function listUserRfqs(buyerUid: string, idToken: string): Promise<SeedRfq[]> {
  const docs = await fsRunQuery({
    collectionId: 'rfqs',
    where: [{ field: 'buyerUid', op: 'EQUAL', value: buyerUid }],
    limit: 100,
    idToken,
  })
  return docs
    .map((d) => ({
      id: normalizeId(d.data.id ?? d._id) as number,
      buyer_id: buyerUid,
      buyer_name: '',
      buyer_company: '',
      buyer_country: String(d.data.destinationCountry || ''),
      title: String(d.data.title || ''),
      category_id: d.data.categoryId ? (normalizeId(d.data.categoryId) as number) : null,
      description: String(d.data.description || ''),
      quantity: Number(d.data.quantity ?? 1),
      unit: String(d.data.unit || 'piece'),
      target_price: d.data.targetPrice != null ? Number(d.data.targetPrice) : null,
      budget_max: d.data.budgetMax != null ? Number(d.data.budgetMax) : null,
      destination_country: String(d.data.destinationCountry || ''),
      deadline: null,
      status: (d.data.status as 'open' | 'closed' | 'awarded') || 'open',
      quotes_count: Number(d.data.quotesCount ?? 0),
      created_at: String(d.data.createdAt || new Date().toISOString()),
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export async function getRfqWithQuotes(rfqId: string, idToken?: string, viewerUid?: string) {
  const clean = sanitizeDocId(rfqId)
  if (!clean) return null
  const [categories, suppliers] = await Promise.all([listCategories(), listSuppliers()])
  const catMap = new Map(categories.map((c) => [String(c.id), c.name]))
  const supMap = new Map(suppliers.map((s) => [String(s.id), s]))

  let rfq: SeedRfq | undefined
  const fsDoc = await fsGetDoc(`rfqs/${clean}`, idToken).catch(() => null)
  const seed = SEED_RFQS.find((r) => String(r.id) === clean)
  if (fsDoc) {
    let buyerName = seed?.buyer_name || 'Verified Buyer'
    let buyerCompany = seed?.buyer_company || 'Global Buyer'
    let buyerCountry = seed?.buyer_country || String(fsDoc.data.destinationCountry || 'Global')
    if (!seed && fsDoc.data.buyerUid) {
      const prof = await fsGetDoc(`userProfiles/${fsDoc.data.buyerUid}`).catch(() => null)
      if (prof) {
        buyerName = String(prof.data.fullName || buyerName)
        buyerCompany = String(prof.data.companyName || buyerName)
        buyerCountry = String(prof.data.country || buyerCountry)
      }
    }
    rfq = {
      id: normalizeId(fsDoc.data.id ?? fsDoc._id) as number,
      buyer_id: String(fsDoc.data.buyerUid || ''),
      buyer_name: buyerName,
      buyer_company: buyerCompany,
      buyer_country: buyerCountry,
      title: String(fsDoc.data.title || ''),
      category_id: fsDoc.data.categoryId ? (normalizeId(fsDoc.data.categoryId) as number) : null,
      description: String(fsDoc.data.description || ''),
      quantity: Number(fsDoc.data.quantity ?? 1),
      unit: String(fsDoc.data.unit || 'piece'),
      target_price: fsDoc.data.targetPrice != null ? Number(fsDoc.data.targetPrice) : null,
      budget_max: fsDoc.data.budgetMax != null ? Number(fsDoc.data.budgetMax) : null,
      destination_country: String(fsDoc.data.destinationCountry || ''),
      deadline: seed?.deadline || null,
      status: (fsDoc.data.status as 'open' | 'closed' | 'awarded') || 'open',
      quotes_count: Number(fsDoc.data.quotesCount ?? 0),
      created_at: String(fsDoc.data.createdAt || new Date().toISOString()),
    }
  } else if (seed) {
    rfq = seed
  }
  if (!rfq) return null

  const quotes: any[] = []
  if (idToken && viewerUid) {
    // Load quotes permitted by Firestore rules (buyer sees all for their RFQ; supplier sees own quotes)
    const whereField = rfq.buyer_id === viewerUid ? 'buyerUid' : 'supplierUid'
    const qDocs = await fsRunQuery({
      parentPath: `rfqs/${clean}`,
      collectionId: 'quotes',
      where: [{ field: whereField, op: 'EQUAL', value: viewerUid }],
      limit: 100,
      idToken,
    }).catch(() => [])
    for (const qd of qDocs) {
      const sup = supMap.get(String(qd.data.supplierId))
      quotes.push({
        id: normalizeId(qd._id),
        rfq_id: rfq.id,
        supplier_id: normalizeId(qd.data.supplierId),
        price: Number(qd.data.price ?? 0),
        lead_time: String(qd.data.leadTime || ''),
        message: String(qd.data.message || ''),
        status: String(qd.data.status || 'pending'),
        created_at: String(qd.data.createdAt || new Date().toISOString()),
        supplier_name: sup?.company_name || 'Verified Supplier',
        supplier_slug: sup?.slug || '',
        verified_badge: sup?.verified_badge ?? 0,
        rating: sup?.rating ?? 4.5,
        supplier_country: sup?.country || 'Global',
      })
    }
  }

  if (quotes.length === 0 && seed) {
    for (const sq of SEED_RFQ_QUOTES.filter((q) => String(q.rfq_id) === clean)) {
      const sup = supMap.get(String(sq.supplier_id))
      quotes.push({
        ...sq,
        supplier_name: sup?.company_name || 'Verified Supplier',
        supplier_slug: sup?.slug || '',
        verified_badge: sup?.verified_badge ?? 0,
        rating: sup?.rating ?? 4.5,
        supplier_country: sup?.country || 'Global',
      })
    }
  }

  return {
    rfq: {
      ...rfq,
      category_name: rfq.category_id != null ? catMap.get(String(rfq.category_id)) || null : null,
    },
    quotes,
  }
}

// ---- Admin Catalog Seeder into Firestore ----

export async function seedCatalogToFirestore(idToken: string, adminUid: string): Promise<{
  categories: number
  suppliers: number
  products: number
  priceTiers: number
  reviews: number
  rfqs: number
}> {
  const writes: FsCommitWrite[] = []

  // Categories
  for (const c of SEED_CATEGORIES) {
    const id = String(c.id)
    const data: Record<string, unknown> = {
      id,
      name: clamp(c.name, 100),
      slug: sanitizeDocId(c.slug),
      icon: clamp(c.icon, 80),
      sortOrder: c.sort_order,
    }
    if (c.parent_id !== null) data.parentId = String(c.parent_id)
    writes.push({ type: 'set', path: `categories/${id}`, data })
  }

  // Suppliers (admin owns seeded storefronts initially so Firestore rules verify ownerUid)
  for (const s of SEED_SUPPLIERS) {
    const id = String(s.id)
    writes.push({
      type: 'set',
      path: `suppliers/${id}`,
      data: {
        id,
        ownerUid: adminUid,
        companyName: clamp(s.company_name, 160),
        slug: sanitizeDocId(s.slug),
        businessType: s.business_type,
        country: clamp(s.country, 80),
        city: clamp(s.city, 80),
        yearEstablished: s.year_established,
        employeesRange: clamp(s.employees_range, 40),
        mainProducts: clamp(s.main_products, 500),
        description: clamp(s.description, 4000),
        verifiedBadge: Boolean(s.verified_badge),
        goldSupplier: Boolean(s.gold_supplier),
        rating: nonNeg(s.rating, 4.5),
        minOrderValue: nonNeg(s.min_order_value, 0),
      },
      serverTimestampFields: ['createdAt', 'updatedAt'],
    })
  }

  // Products
  for (const p of SEED_PRODUCTS) {
    const id = String(p.id)
    const data: Record<string, unknown> = {
      id,
      supplierId: String(p.supplier_id),
      ownerUid: adminUid,
      title: clamp(p.title, 200),
      slug: sanitizeDocId(p.slug),
      description: clamp(p.description, 5000),
      mainImage: clamp(p.main_image, 1000),
      minOrderQty: Math.max(1, p.min_order_qty),
      unit: clamp(p.unit, 40),
      priceMin: nonNeg(p.price_min, 0),
      priceMax: nonNeg(p.price_max, p.price_min),
      currency: clamp(p.currency, 10),
      dropshipAvailable: Boolean(p.dropship_available),
      status: p.status,
    }
    if (p.category_id !== null) data.categoryId = String(p.category_id)
    writes.push({
      type: 'set',
      path: `products/${id}`,
      data,
      serverTimestampFields: ['createdAt', 'updatedAt'],
    })
  }

  // Commit categories + suppliers first so exists() rules pass for subcollections & products
  const catAndSupWrites = writes.filter((w) => w.path.startsWith('categories/') || w.path.startsWith('suppliers/'))
  const prodWrites = writes.filter((w) => w.path.startsWith('products/'))

  await fsCommit(catAndSupWrites, idToken)
  await fsCommit(prodWrites, idToken)

  // Price tiers + reviews + RFQs
  const secondaryWrites: FsCommitWrite[] = []
  for (const t of SEED_PRICE_TIERS) {
    const data: Record<string, unknown> = {
      productId: String(t.product_id),
      minQty: t.min_qty,
      price: nonNeg(t.price, 0),
    }
    if (t.max_qty !== null) data.maxQty = t.max_qty
    secondaryWrites.push({ type: 'set', path: `products/${t.product_id}/priceTiers/${t.id}`, data })
  }
  for (const r of SEED_REVIEWS) {
    secondaryWrites.push({
      type: 'set',
      path: `products/${r.product_id}/reviews/${r.id}`,
      data: {
        productId: String(r.product_id),
        authorUid: adminUid,
        authorName: clamp(r.company_name || r.full_name, 120),
        rating: r.rating,
        comment: clamp(r.comment, 2000),
      },
      serverTimestampFields: ['createdAt'],
    })
  }
  for (const rfq of SEED_RFQS) {
    const data: Record<string, unknown> = {
      id: String(rfq.id),
      buyerUid: adminUid,
      title: clamp(rfq.title, 200),
      description: clamp(rfq.description, 4000),
      quantity: Math.max(1, rfq.quantity),
      unit: clamp(rfq.unit, 40),
      destinationCountry: clamp(rfq.destination_country, 80),
      status: 'open',
      quotesCount: rfq.quotes_count,
    }
    if (rfq.category_id !== null) data.categoryId = String(rfq.category_id)
    if (rfq.target_price !== null) data.targetPrice = nonNeg(rfq.target_price, 0)
    if (rfq.budget_max !== null) data.budgetMax = nonNeg(rfq.budget_max, 0)
    secondaryWrites.push({
      type: 'set',
      path: `rfqs/${rfq.id}`,
      data,
      serverTimestampFields: ['createdAt', 'updatedAt'],
    })
  }
  await fsCommit(secondaryWrites, idToken)
  invalidateCatalogCache()

  return {
    categories: SEED_CATEGORIES.length,
    suppliers: SEED_SUPPLIERS.length,
    products: SEED_PRODUCTS.length,
    priceTiers: SEED_PRICE_TIERS.length,
    reviews: SEED_REVIEWS.length,
    rfqs: SEED_RFQS.length,
  }
}

export async function ensureUserProfileInFirestore(params: {
  uid: string
  email: string
  fullName: string
  role?: string
  companyName?: string
  country?: string
  phone?: string
  idToken: string
}) {
  const allowedRoles = ['buyer', 'dropshipper', 'manufacturer', 'wholesaler']
  const role = params.role && allowedRoles.includes(params.role) ? params.role : 'buyer'
  const fullName = clamp(params.fullName || params.email.split('@')[0] || 'Trade Member', 120) || 'Trade Member'
  const email = clamp(params.email.toLowerCase(), 254)

  const existingProfile = await fsGetDoc(`userProfiles/${params.uid}`, params.idToken).catch(() => null)
  if (!existingProfile) {
    const profData: Record<string, unknown> = {
      uid: params.uid,
      fullName,
      role,
      isVerified: false,
    }
    if (params.companyName) profData.companyName = clamp(params.companyName, 160)
    if (params.country) profData.country = clamp(params.country, 80)
    await fsSetDoc(`userProfiles/${params.uid}`, profData, ['createdAt', 'updatedAt'], params.idToken)
  } else {
    const updateData: Record<string, unknown> = { fullName }
    if (params.companyName) updateData.companyName = clamp(params.companyName, 160)
    if (params.country) updateData.country = clamp(params.country, 80)
    await fsUpdateDoc(`userProfiles/${params.uid}`, updateData, ['updatedAt'], params.idToken).catch(() => {})
  }

  const existingPrivate = await fsGetDoc(`users/${params.uid}/private/info`, params.idToken).catch(() => null)
  if (!existingPrivate) {
    const privData: Record<string, unknown> = {
      uid: params.uid,
      email,
    }
    if (params.phone) privData.phone = clamp(params.phone, 40)
    await fsSetDoc(`users/${params.uid}/private/info`, privData, ['updatedAt'], params.idToken).catch(() => {})
  }

  const resolvedRole = existingProfile?.data?.role ? String(existingProfile.data.role) : role

  if (resolvedRole === 'manufacturer' || resolvedRole === 'wholesaler') {
    const existingSup = await getSupplierByOwnerUid(params.uid, params.idToken).catch(() => null)
    if (!existingSup) {
      const supId = generateNumericId()
      const displayName = clamp(params.companyName || fullName, 160) || 'Global Supplier'
      const rawSlug = displayName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80) || 'supplier'
      const slug = `${rawSlug}-${supId.slice(-4)}`
      await fsCreateDoc(
        `suppliers/${supId}`,
        {
          id: supId,
          ownerUid: params.uid,
          companyName: displayName,
          slug: sanitizeDocId(slug),
          businessType: resolvedRole,
          country: clamp(params.country || 'Global', 80) || 'Global',
          description: clamp(`${displayName} is a ${resolvedRole} on Axe's Era Trade HUB.`, 4000),
          verifiedBadge: false,
          goldSupplier: false,
        },
        ['createdAt', 'updatedAt'],
        params.idToken
      ).catch(() => {})
      invalidateCatalogCache()
    }
  }

  return {
    id: params.uid,
    uid: params.uid,
    email,
    full_name: existingProfile?.data?.fullName ? String(existingProfile.data.fullName) : fullName,
    role: resolvedRole,
    company_name: existingProfile?.data?.companyName ? String(existingProfile.data.companyName) : params.companyName,
    country: existingProfile?.data?.country ? String(existingProfile.data.country) : params.country,
  }
}

export {
  fsCommit,
  fsCreateDoc,
  fsDeleteDoc,
  fsGetDoc,
  fsRunQuery,
  fsSetDoc,
  fsUpdateDoc,
  generateNumericId,
  normalizeId,
  sanitizeDocId,
  clamp,
  nonNeg,
}
