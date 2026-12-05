import { Hono } from 'hono'
import { slugify } from '../lib/auth'
import {
  ALL_PLATFORMS,
  PLATFORM_META,
  fetchStoreProducts,
  pushProductToStore,
  testStoreConnection,
  type StoreCreds,
} from '../lib/connectors'
import { calculateListingPricing, type MarkupType } from '../lib/listing-optimizer'
import type { AppBindings, AppVariables } from '../lib/middleware'
import {
  clamp,
  ensureSupplierForUser,
  fsCommit,
  fsCreateDoc,
  fsGetDoc,
  fsRunQuery,
  fsUpdateDoc,
  generateNumericId,
  getProductById,
  invalidateCatalogCache,
  listActiveProducts,
  nonNeg,
  normalizeId,
  sanitizeDocId,
} from '../lib/firestore-data'
import { FirestoreApiError, type FsCommitWrite } from '../lib/firestore-rest'

const api = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

// Store API credentials are intentionally NOT persisted to Firestore (per firebase-blueprint.json & firestore.rules).
// They are held transiently in memory for the current server session only.
export interface TransientStoreCreds {
  api_key?: string
  api_secret?: string
  access_token?: string
  sandbox?: boolean
}

const transientCreds = new Map<string, TransientStoreCreds>()

function credKey(uid: string, storeId: string) {
  return `${uid}:${storeId}`
}

export function getTransientCreds(uid: string, storeId: string): TransientStoreCreds {
  return transientCreds.get(credKey(uid, storeId)) || {}
}

export function setTransientCreds(uid: string, storeId: string, creds: TransientStoreCreds) {
  const prev = transientCreds.get(credKey(uid, storeId)) || {}
  const merged: TransientStoreCreds = {
    api_key: creds.api_key !== undefined ? creds.api_key || undefined : prev.api_key,
    api_secret: creds.api_secret !== undefined ? creds.api_secret || undefined : prev.api_secret,
    access_token: creds.access_token !== undefined ? creds.access_token || undefined : prev.access_token,
    sandbox: creds.sandbox !== undefined ? creds.sandbox : prev.sandbox,
  }
  if (merged.api_key || merged.api_secret || merged.access_token || merged.sandbox) {
    transientCreds.set(credKey(uid, storeId), merged)
  }
}

export function hasTransientCreds(uid: string, storeId: string): boolean {
  const c = transientCreds.get(credKey(uid, storeId))
  return Boolean(c && (c.access_token || (c.api_key && c.api_secret)))
}

// GET /api/stores/platforms - metadata about supported platforms
api.get('/platforms', async (c) => {
  return c.json({
    platforms: ALL_PLATFORMS.map((p) => ({ key: p, ...PLATFORM_META[p] })),
  })
})

// GET /api/stores - list current user's store connections
api.get('/', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const docs = await fsRunQuery({
    parentPath: `users/${user.uid}`,
    collectionId: 'storeConnections',
    limit: 100,
    idToken,
  })

  const stores = docs
    .map((d) => {
      const platform = String(d.data.platform || '')
      const meta = PLATFORM_META[platform]
      return {
        id: normalizeId(d._id),
        platform,
        platform_name: meta?.name || platform,
        live: Boolean(meta?.live),
        bidirectional: Boolean(meta?.bidirectional),
        store_name: String(d.data.storeName || ''),
        store_url: d.data.storeUrl ? String(d.data.storeUrl) : null,
        status: String(d.data.status || 'disconnected'),
        has_session_creds: hasTransientCreds(user.uid, d._id),
        last_synced_at: String(d.data.updatedAt || d.data.createdAt || ''),
        last_sync_result: d.data.lastSyncResult ? String(d.data.lastSyncResult) : null,
        products_synced_count: Number(d.data.productsSyncedCount ?? 0),
        created_at: String(d.data.createdAt || new Date().toISOString()),
      }
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at))

  return c.json({ stores })
})

// POST /api/stores - create a new store connection (tests it first)
api.post('/', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const body = await c.req.json().catch(() => null)
  if (!body || !body.platform || !body.store_name) {
    return c.json({ error: 'platform and store_name required' }, 400)
  }
  if (!ALL_PLATFORMS.includes(body.platform)) return c.json({ error: 'Unsupported platform' }, 400)

  const creds: StoreCreds = {
    store_url: body.store_url,
    api_key: body.api_key,
    api_secret: body.api_secret,
    access_token: body.access_token,
    sandbox: Boolean(body.sandbox),
  }

  const testResult = await testStoreConnection(body.platform, creds)

  const storeId = generateNumericId()
  const docData: Record<string, unknown> = {
    userId: user.uid,
    platform: body.platform,
    storeName: clamp(body.store_name, 160),
    status: testResult.success ? 'connected' : 'error',
    lastSyncResult: clamp(testResult.message || '', 500),
    productsSyncedCount: 0,
  }
  if (body.store_url) {
    docData.storeUrl = clamp(body.store_url, 300)
  } else if (body.platform === 'ebay' && body.sandbox) {
    docData.storeUrl = 'https://www.sandbox.ebay.com'
  } else if (body.platform === 'cjdropshipping') {
    docData.storeUrl = 'https://developers.cjdropshipping.com'
  }

  try {
    await fsCreateDoc(
      `users/${user.uid}/storeConnections/${storeId}`,
      docData,
      ['createdAt', 'updatedAt'],
      idToken
    )

    if (body.api_key || body.api_secret || body.access_token || testResult.resolved_access_token || body.sandbox) {
      setTransientCreds(user.uid, storeId, {
        api_key: body.api_key || undefined,
        api_secret: body.api_secret || undefined,
        access_token: testResult.resolved_access_token || body.access_token || undefined,
        sandbox: Boolean(body.sandbox),
      })
    }

    return c.json({
      success: true,
      id: normalizeId(storeId),
      has_session_creds: hasTransientCreds(user.uid, storeId),
      connection_test: testResult,
    })
  } catch (err: any) {
    if (err instanceof FirestoreApiError) {
      return c.json({ error: err.message }, err.status === 403 ? 403 : 400)
    }
    return c.json({ error: err?.message || 'Failed to save store connection' }, 500)
  }
})

// POST /api/stores/:id/credentials - refresh transient session credentials & re-test
api.post('/:id/credentials', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const id = sanitizeDocId(c.req.param('id'))
  const storeDoc = await fsGetDoc(`users/${user.uid}/storeConnections/${id}`, idToken).catch(() => null)
  if (!storeDoc) return c.json({ error: 'Store connection not found' }, 404)

  const body = await c.req.json().catch(() => null)
  if (!body) return c.json({ error: 'Invalid body' }, 400)

  const nextUrl =
    body.store_url !== undefined && String(body.store_url).trim()
      ? clamp(body.store_url, 300)
      : storeDoc.data.storeUrl
        ? String(storeDoc.data.storeUrl)
        : undefined

  setTransientCreds(user.uid, id, {
    api_key: body.api_key !== undefined ? String(body.api_key).trim() : undefined,
    api_secret: body.api_secret !== undefined ? String(body.api_secret).trim() : undefined,
    access_token: body.access_token !== undefined ? String(body.access_token).trim() : undefined,
    sandbox: body.sandbox !== undefined ? Boolean(body.sandbox) : undefined,
  })

  const creds = getTransientCreds(user.uid, id)
  const testResult = await testStoreConnection(String(storeDoc.data.platform), {
    store_url: nextUrl,
    ...creds,
  })

  if (testResult.resolved_access_token) {
    setTransientCreds(user.uid, id, { access_token: testResult.resolved_access_token })
  }

  const patch: Record<string, unknown> = {
    status: testResult.success ? 'connected' : 'error',
    lastSyncResult: clamp(testResult.message || '', 500),
  }
  if (nextUrl && nextUrl !== storeDoc.data.storeUrl) patch.storeUrl = nextUrl

  await fsUpdateDoc(`users/${user.uid}/storeConnections/${id}`, patch, ['updatedAt'], idToken)

  return c.json({
    success: testResult.success,
    has_session_creds: hasTransientCreds(user.uid, id),
    connection_test: testResult,
  })
})

// POST /api/stores/:id/test - re-test an existing connection
api.post('/:id/test', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const id = sanitizeDocId(c.req.param('id'))
  const storeDoc = await fsGetDoc(`users/${user.uid}/storeConnections/${id}`, idToken).catch(() => null)
  if (!storeDoc) return c.json({ error: 'Store connection not found' }, 404)

  const creds = getTransientCreds(user.uid, id)
  const testResult = await testStoreConnection(String(storeDoc.data.platform), {
    store_url: storeDoc.data.storeUrl ? String(storeDoc.data.storeUrl) : undefined,
    ...creds,
  })

  if (testResult.resolved_access_token) {
    setTransientCreds(user.uid, id, { access_token: testResult.resolved_access_token })
  }

  await fsUpdateDoc(
    `users/${user.uid}/storeConnections/${id}`,
    {
      status: testResult.success ? 'connected' : 'error',
      lastSyncResult: clamp(testResult.message || '', 500),
    },
    ['updatedAt'],
    idToken
  )

  return c.json({
    connection_test: testResult,
    has_session_creds: hasTransientCreds(user.uid, id),
  })
})

// GET /api/stores/:id/remote-products - pull/search products FROM Shopify, eBay, CJdropshipping, or WooCommerce
api.get('/:id/remote-products', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const id = sanitizeDocId(c.req.param('id'))
  const storeDoc = await fsGetDoc(`users/${user.uid}/storeConnections/${id}`, idToken).catch(() => null)
  if (!storeDoc) return c.json({ error: 'Store connection not found' }, 404)

  const platform = String(storeDoc.data.platform || '')
  const creds = getTransientCreds(user.uid, id)
  const query = c.req.query('q') || ''
  const limit = Math.min(50, Math.max(1, parseInt(c.req.query('limit') || '20', 10) || 20))

  const result = await fetchStoreProducts(
    platform,
    {
      store_url: storeDoc.data.storeUrl ? String(storeDoc.data.storeUrl) : undefined,
      ...creds,
    },
    { query, limit }
  )

  if (result.resolved_access_token) {
    setTransientCreds(user.uid, id, { access_token: result.resolved_access_token })
  }

  return c.json(
    {
      ...result,
      platform,
      store_name: String(storeDoc.data.storeName || ''),
      has_session_creds: hasTransientCreds(user.uid, id),
    },
    result.success ? 200 : 400
  )
})

// POST /api/stores/:id/import-products - import selected remote products INTO Axe's Era Trade HUB
api.post('/:id/import-products', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const id = sanitizeDocId(c.req.param('id'))
  const storeDoc = await fsGetDoc(`users/${user.uid}/storeConnections/${id}`, idToken).catch(() => null)
  if (!storeDoc) return c.json({ error: 'Store connection not found' }, 404)

  const body = await c.req.json().catch(() => null)
  const items = Array.isArray(body?.products) ? body.products : []
  if (items.length === 0) {
    return c.json({ error: 'Select at least one product to import.' }, 400)
  }

  let supplier
  try {
    supplier = await ensureSupplierForUser(user, idToken)
  } catch (err: any) {
    return c.json({ error: err?.message || 'Could not initialize your seller storefront.' }, 500)
  }

  const categoryId = body.category_id ? sanitizeDocId(body.category_id) : undefined
  const markupType = (body.markup_type || 'percent') as MarkupType
  const markupValue = Number.isFinite(Number(body.markup_value)) ? Number(body.markup_value) : 0
  const roundTo99 = Boolean(body.round_to_99)
  const dropshipAvailable = body.dropship_available !== undefined ? Boolean(body.dropship_available) : true
  const status = body.status === 'draft' ? 'draft' : 'active'

  const existingProducts = await listActiveProducts()
  const usedSlugs = new Set(existingProducts.map((p) => p.slug))

  const imported: { id: number | string; slug: string; title: string; price: number; external_id: string }[] = []
  const errors: { title: string; error: string }[] = []

  for (const raw of items.slice(0, 30)) {
    const title = clamp(raw.title || 'Imported Product', 200)
    if (!title) continue

    const sourcePrice = nonNeg(raw.price, 0)
    const calc =
      markupValue !== 0 || roundTo99
        ? calculateListingPricing({
            cost: sourcePrice,
            markupType,
            markupValue,
            platform: 'hub',
            roundTo99,
          })
        : null
    const finalPrice = raw.override_price !== undefined ? nonNeg(raw.override_price, sourcePrice) : (calc ? calc.listedPrice : sourcePrice)

    const baseSlug = sanitizeDocId(slugify(title)).slice(0, 96) || 'product'
    let slug = baseSlug
    let n = 1
    while (usedSlugs.has(slug)) {
      slug = `${baseSlug}-${n++}`
    }
    usedSlugs.add(slug)

    const productId = generateNumericId()
    const tagsStr = Array.isArray(raw.tags)
      ? raw.tags.join(', ')
      : String(raw.tags || storeDoc.data.platform || '')

    const docData: Record<string, unknown> = {
      id: productId,
      supplierId: String(supplier.id),
      ownerUid: user.uid,
      title,
      slug: sanitizeDocId(slug),
      description: clamp(raw.description || `Imported from ${storeDoc.data.storeName}.`, 5000),
      mainImage: clamp(raw.main_image || '', 1000),
      minOrderQty: Math.max(1, Math.floor(nonNeg(raw.min_order_qty, 1))),
      unit: clamp(raw.unit || 'piece', 40),
      priceMin: finalPrice,
      priceMax: Math.max(finalPrice, nonNeg(raw.compare_at_price, finalPrice)),
      currency: clamp(raw.currency || 'USD', 10),
      dropshipAvailable,
      status,
    }
    if (categoryId) docData.categoryId = categoryId
    if (raw.sku) docData.modelNumber = clamp(raw.sku, 80)
    if (raw.origin_country) docData.originCountry = clamp(raw.origin_country, 80)
    if (tagsStr.trim()) docData.tags = clamp(tagsStr, 400)

    try {
      await fsCreateDoc(`products/${productId}`, docData, ['createdAt', 'updatedAt'], idToken)

      // Record bidirectional mapping in user's productListings as synced
      const listingId = generateNumericId()
      const listingData: Record<string, unknown> = {
        userId: user.uid,
        productId,
        storeConnectionId: id,
        listedPrice: finalPrice,
        syncStatus: 'synced',
      }
      if (raw.external_id) listingData.externalId = clamp(raw.external_id, 128)
      if (raw.external_url) listingData.externalUrl = clamp(raw.external_url, 500)

      await fsCreateDoc(
        `users/${user.uid}/productListings/${listingId}`,
        listingData,
        ['createdAt', 'updatedAt'],
        idToken
      )

      imported.push({
        id: normalizeId(productId),
        slug,
        title,
        price: finalPrice,
        external_id: String(raw.external_id || ''),
      })
    } catch (err: any) {
      errors.push({ title, error: err?.message || 'Import failed' })
    }
  }

  if (imported.length > 0) {
    invalidateCatalogCache()
    const summary = `Imported ${imported.length} product(s) into Axe's Era Trade HUB${errors.length ? `, ${errors.length} failed` : ''}.`
    await fsUpdateDoc(
      `users/${user.uid}/storeConnections/${id}`,
      {
        lastSyncResult: clamp(summary, 500),
        productsSyncedCount: Number(storeDoc.data.productsSyncedCount ?? 0) + imported.length,
      },
      ['updatedAt'],
      idToken
    ).catch(() => {})
  }

  return c.json({
    success: imported.length > 0,
    imported_count: imported.length,
    failed_count: errors.length,
    imported,
    errors,
    message: `Imported ${imported.length} product${imported.length === 1 ? '' : 's'} into your catalog${errors.length ? ` (${errors.length} failed)` : ''}.`,
  })
})

// DELETE /api/stores/:id
api.delete('/:id', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const id = sanitizeDocId(c.req.param('id'))
  transientCreds.delete(credKey(user.uid, id))

  const listings = await fsRunQuery({
    parentPath: `users/${user.uid}`,
    collectionId: 'productListings',
    where: [{ field: 'storeConnectionId', op: 'EQUAL', value: id }],
    limit: 200,
    idToken,
  }).catch(() => [])

  const writes: FsCommitWrite[] = [{ type: 'delete', path: `users/${user.uid}/storeConnections/${id}` }]
  for (const l of listings) {
    writes.push({ type: 'delete', path: `users/${user.uid}/productListings/${l._id}` })
  }
  await fsCommit(writes, idToken)
  return c.json({ success: true })
})

// POST /api/stores/:id/sync - push pending/error listings for this store
api.post('/:id/sync', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const id = sanitizeDocId(c.req.param('id'))
  const storeDoc = await fsGetDoc(`users/${user.uid}/storeConnections/${id}`, idToken).catch(() => null)
  if (!storeDoc) return c.json({ error: 'Store connection not found' }, 404)

  const allListings = await fsRunQuery({
    parentPath: `users/${user.uid}`,
    collectionId: 'productListings',
    where: [{ field: 'storeConnectionId', op: 'EQUAL', value: id }],
    limit: 200,
    idToken,
  })
  const pendingListings = allListings.filter(
    (l) => l.data.syncStatus === 'pending' || l.data.syncStatus === 'error'
  )

  const creds = getTransientCreds(user.uid, id)
  let synced = 0
  let failed = 0

  for (const listing of pendingListings) {
    const product = await getProductById(listing.data.productId, idToken).catch(() => null)
    if (!product) {
      failed++
      continue
    }
    const result = await pushProductToStore(
      String(storeDoc.data.platform),
      {
        store_url: storeDoc.data.storeUrl ? String(storeDoc.data.storeUrl) : undefined,
        ...creds,
      },
      {
        title: product.title,
        description: product.description,
        price: Number(listing.data.listedPrice ?? product.price_min),
        currency: product.currency,
        main_image: product.main_image,
        sku: product.model_number,
        tags: product.tags,
        origin_country: product.origin_country,
        vendor: user.company_name || user.full_name || "Axe's Era Trade HUB",
        external_id: listing.data.externalId ? String(listing.data.externalId) : undefined,
      }
    )

    if (result.resolved_access_token) {
      setTransientCreds(user.uid, id, { access_token: result.resolved_access_token })
      creds.access_token = result.resolved_access_token
    }

    if (result.success) {
      synced++
      const patch: Record<string, unknown> = {
        syncStatus: 'synced',
        errorMessage: '',
      }
      if (result.external_id) patch.externalId = clamp(result.external_id, 128)
      if (result.external_url) patch.externalUrl = clamp(result.external_url, 500)
      await fsUpdateDoc(`users/${user.uid}/productListings/${listing._id}`, patch, ['updatedAt'], idToken)
    } else {
      failed++
      await fsUpdateDoc(
        `users/${user.uid}/productListings/${listing._id}`,
        {
          syncStatus: 'error',
          errorMessage: clamp(result.message || 'Sync failed', 500),
        },
        ['updatedAt'],
        idToken
      )
    }
  }

  const summary = `Synced ${synced} product(s)${failed ? `, ${failed} failed` : ''}.`
  await fsUpdateDoc(
    `users/${user.uid}/storeConnections/${id}`,
    {
      lastSyncResult: clamp(summary, 500),
      productsSyncedCount: Number(storeDoc.data.productsSyncedCount ?? 0) + synced,
    },
    ['updatedAt'],
    idToken
  )

  return c.json({ success: true, synced, failed, total: pendingListings.length, summary })
})

export default api
