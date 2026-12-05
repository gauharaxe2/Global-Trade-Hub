import { Hono } from 'hono'
import { pushProductToStore } from '../lib/connectors'
import { getTransientCreds, setTransientCreds } from './api-stores'
import type { AppBindings, AppVariables } from '../lib/middleware'
import {
  clamp,
  fsCreateDoc,
  fsDeleteDoc,
  fsGetDoc,
  fsRunQuery,
  fsUpdateDoc,
  generateNumericId,
  getProductById,
  nonNeg,
  normalizeId,
  sanitizeDocId,
} from '../lib/firestore-data'
import { FirestoreApiError } from '../lib/firestore-rest'

const api = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

// GET /api/listings - all listings for current user's connected stores
api.get('/', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const [listingDocs, storeDocs] = await Promise.all([
    fsRunQuery({
      parentPath: `users/${user.uid}`,
      collectionId: 'productListings',
      limit: 200,
      idToken,
    }),
    fsRunQuery({
      parentPath: `users/${user.uid}`,
      collectionId: 'storeConnections',
      limit: 100,
      idToken,
    }),
  ])

  const storeMap = new Map(storeDocs.map((s) => [s._id, s.data]))

  const listings = await Promise.all(
    listingDocs.map(async (d) => {
      const product = await getProductById(d.data.productId, idToken).catch(() => null)
      const store = storeMap.get(String(d.data.storeConnectionId))
      return {
        id: normalizeId(d._id),
        product_id: normalizeId(d.data.productId),
        product_slug: product?.slug || null,
        store_connection_id: normalizeId(d.data.storeConnectionId),
        external_id: d.data.externalId ? String(d.data.externalId) : null,
        external_url: d.data.externalUrl ? String(d.data.externalUrl) : null,
        cost_price: product?.price_min ?? 0,
        listed_price: d.data.listedPrice != null ? Number(d.data.listedPrice) : product?.price_min ?? 0,
        sync_status: String(d.data.syncStatus || 'pending'),
        error_message: d.data.errorMessage ? String(d.data.errorMessage) : null,
        last_synced_at: String(d.data.updatedAt || ''),
        created_at: String(d.data.createdAt || new Date().toISOString()),
        product_title: product?.title || 'Product',
        main_image: product?.main_image || '',
        platform: String(store?.platform || ''),
        store_name: String(store?.storeName || 'Store'),
      }
    })
  )

  listings.sort((a, b) => b.created_at.localeCompare(a.created_at))
  return c.json({ listings })
})

// POST /api/listings - link a product to a store connection
api.post('/', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const body = await c.req.json().catch(() => null)
  if (!body || !body.product_id || !body.store_connection_id) {
    return c.json({ error: 'product_id and store_connection_id required' }, 400)
  }

  const productId = sanitizeDocId(body.product_id)
  const storeConnectionId = sanitizeDocId(body.store_connection_id)

  const [storeDoc, product, existingListings] = await Promise.all([
    fsGetDoc(`users/${user.uid}/storeConnections/${storeConnectionId}`, idToken).catch(() => null),
    getProductById(productId, idToken),
    fsRunQuery({
      parentPath: `users/${user.uid}`,
      collectionId: 'productListings',
      where: [
        { field: 'storeConnectionId', op: 'EQUAL', value: storeConnectionId },
        { field: 'productId', op: 'EQUAL', value: productId },
      ],
      limit: 1,
      idToken,
    }).catch(() => []),
  ])

  if (!storeDoc) return c.json({ error: 'Store connection not found' }, 404)
  if (!product) return c.json({ error: 'Product not found' }, 404)
  if (existingListings.length > 0) {
    return c.json({ error: 'This product is already listed on that store.' }, 409)
  }

  const listingId = generateNumericId()
  try {
    await fsCreateDoc(
      `users/${user.uid}/productListings/${listingId}`,
      {
        userId: user.uid,
        productId,
        storeConnectionId,
        listedPrice: nonNeg(body.listed_price ?? product.price_min, product.price_min),
        syncStatus: 'pending',
      },
      ['createdAt', 'updatedAt'],
      idToken
    )
    return c.json({ success: true, id: normalizeId(listingId) })
  } catch (err: any) {
    if (err instanceof FirestoreApiError) {
      return c.json({ error: err.message }, err.status === 403 ? 403 : 400)
    }
    return c.json({ error: 'Failed to create listing' }, 500)
  }
})

// POST /api/listings/push - create & immediately push an optimized listing to 1..N stores (Shopify, eBay, CJ, Woo)
api.post('/push', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const body = await c.req.json().catch(() => null)
  if (!body || !body.product_id) {
    return c.json({ error: 'product_id is required' }, 400)
  }

  const rawIds: string[] = Array.isArray(body.store_connection_ids)
    ? body.store_connection_ids.map((x: any) => sanitizeDocId(x)).filter(Boolean)
    : body.store_connection_id
      ? [sanitizeDocId(body.store_connection_id)]
      : []

  if (rawIds.length === 0) {
    return c.json({ error: 'Select at least one connected store.' }, 400)
  }

  const productId = sanitizeDocId(body.product_id)
  const product = await getProductById(productId, idToken)
  if (!product) return c.json({ error: 'Product not found' }, 404)

  const pushNow = body.push_now !== false
  const listedPrice = nonNeg(body.listed_price ?? product.price_min, product.price_min)
  const compareAtPrice = body.compare_at_price ? nonNeg(body.compare_at_price, 0) : undefined
  const quantity = Math.max(1, Math.floor(nonNeg(body.quantity, 50)))

  const results: Array<{
    store_connection_id: number | string
    store_name: string
    platform: string
    listing_id?: number | string
    sync_status: string
    external_id?: string
    external_url?: string
    message: string
  }> = []

  for (const storeId of rawIds.slice(0, 10)) {
    const storeDoc = await fsGetDoc(`users/${user.uid}/storeConnections/${storeId}`, idToken).catch(() => null)
    if (!storeDoc) {
      results.push({
        store_connection_id: normalizeId(storeId),
        store_name: 'Unknown Store',
        platform: '',
        sync_status: 'error',
        message: 'Store connection not found.',
      })
      continue
    }

    const platform = String(storeDoc.data.platform || '')
    const storeName = String(storeDoc.data.storeName || 'Store')

    // Reuse existing listing doc if product is already linked to this store
    const existing = await fsRunQuery({
      parentPath: `users/${user.uid}`,
      collectionId: 'productListings',
      where: [
        { field: 'storeConnectionId', op: 'EQUAL', value: storeId },
        { field: 'productId', op: 'EQUAL', value: productId },
      ],
      limit: 1,
      idToken,
    }).catch(() => [])

    const listingId = existing.length > 0 ? existing[0]._id : generateNumericId()
    if (existing.length === 0) {
      await fsCreateDoc(
        `users/${user.uid}/productListings/${listingId}`,
        {
          userId: user.uid,
          productId,
          storeConnectionId: storeId,
          listedPrice,
          syncStatus: 'pending',
        },
        ['createdAt', 'updatedAt'],
        idToken
      )
    } else {
      await fsUpdateDoc(
        `users/${user.uid}/productListings/${listingId}`,
        { listedPrice, syncStatus: 'pending', errorMessage: '' },
        ['updatedAt'],
        idToken
      )
    }

    if (!pushNow) {
      results.push({
        store_connection_id: normalizeId(storeId),
        store_name: storeName,
        platform,
        listing_id: normalizeId(listingId),
        sync_status: 'pending',
        message: `Queued for ${storeName}. Click Sync to push live.`,
      })
      continue
    }

    const creds = getTransientCreds(user.uid, storeId)
    const pushRes = await pushProductToStore(
      platform,
      {
        store_url: storeDoc.data.storeUrl ? String(storeDoc.data.storeUrl) : undefined,
        ...creds,
      },
      {
        title: String(body.custom_title || product.title),
        description: String(body.custom_description ?? product.description ?? ''),
        price: listedPrice,
        compare_at_price: compareAtPrice,
        currency: product.currency || 'USD',
        main_image: product.main_image,
        sku: String(body.sku || product.model_number || ''),
        tags: body.tags !== undefined ? body.tags : product.tags,
        quantity,
        origin_country: product.origin_country,
        vendor: user.company_name || user.full_name || "Axe's Era Trade HUB",
        external_id: existing[0]?.data?.externalId ? String(existing[0].data.externalId) : undefined,
      }
    )

    if (pushRes.resolved_access_token) {
      setTransientCreds(user.uid, storeId, { access_token: pushRes.resolved_access_token })
    }

    if (pushRes.success) {
      const patch: Record<string, unknown> = {
        listedPrice,
        syncStatus: 'synced',
        errorMessage: '',
      }
      if (pushRes.external_id) patch.externalId = clamp(pushRes.external_id, 128)
      if (pushRes.external_url) patch.externalUrl = clamp(pushRes.external_url, 500)
      await fsUpdateDoc(`users/${user.uid}/productListings/${listingId}`, patch, ['updatedAt'], idToken)
      await fsUpdateDoc(
        `users/${user.uid}/storeConnections/${storeId}`,
        {
          lastSyncResult: clamp(pushRes.message, 500),
          productsSyncedCount: Number(storeDoc.data.productsSyncedCount ?? 0) + 1,
        },
        ['updatedAt'],
        idToken
      ).catch(() => {})

      results.push({
        store_connection_id: normalizeId(storeId),
        store_name: storeName,
        platform,
        listing_id: normalizeId(listingId),
        sync_status: 'synced',
        external_id: pushRes.external_id,
        external_url: pushRes.external_url,
        message: pushRes.message,
      })
    } else {
      await fsUpdateDoc(
        `users/${user.uid}/productListings/${listingId}`,
        {
          listedPrice,
          syncStatus: 'error',
          errorMessage: clamp(pushRes.message || 'Push failed', 500),
        },
        ['updatedAt'],
        idToken
      )
      results.push({
        store_connection_id: normalizeId(storeId),
        store_name: storeName,
        platform,
        listing_id: normalizeId(listingId),
        sync_status: 'error',
        message: pushRes.message,
      })
    }
  }

  const syncedCount = results.filter((r) => r.sync_status === 'synced').length
  const errorCount = results.filter((r) => r.sync_status === 'error').length
  const queuedCount = results.filter((r) => r.sync_status === 'pending').length

  return c.json({
    success: errorCount === 0,
    synced: syncedCount,
    queued: queuedCount,
    failed: errorCount,
    results,
  })
})

// PUT /api/listings/:id - update listed price
api.put('/:id', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const id = sanitizeDocId(c.req.param('id'))
  const existing = await fsGetDoc(`users/${user.uid}/productListings/${id}`, idToken).catch(() => null)
  if (!existing) return c.json({ error: 'Listing not found' }, 404)

  const body = await c.req.json().catch(() => null)
  if (!body || body.listed_price === undefined) {
    return c.json({ error: 'listed_price required' }, 400)
  }

  await fsUpdateDoc(
    `users/${user.uid}/productListings/${id}`,
    {
      listedPrice: nonNeg(body.listed_price, 0),
      syncStatus: existing.data.syncStatus === 'error' ? 'pending' : existing.data.syncStatus,
    },
    ['updatedAt'],
    idToken
  )
  return c.json({ success: true })
})

// POST /api/listings/:id/sync - push/retry a single listing on demand
api.post('/:id/sync', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const id = sanitizeDocId(c.req.param('id'))
  const listing = await fsGetDoc(`users/${user.uid}/productListings/${id}`, idToken).catch(() => null)
  if (!listing) return c.json({ error: 'Listing not found' }, 404)

  const storeId = String(listing.data.storeConnectionId || '')
  const [storeDoc, product] = await Promise.all([
    fsGetDoc(`users/${user.uid}/storeConnections/${storeId}`, idToken).catch(() => null),
    getProductById(listing.data.productId, idToken).catch(() => null),
  ])
  if (!storeDoc) return c.json({ error: 'Connected store not found' }, 404)
  if (!product) return c.json({ error: 'Product not found' }, 404)

  const creds = getTransientCreds(user.uid, storeId)
  const pushRes = await pushProductToStore(
    String(storeDoc.data.platform),
    {
      store_url: storeDoc.data.storeUrl ? String(storeDoc.data.storeUrl) : undefined,
      ...creds,
    },
    {
      title: product.title,
      description: product.description,
      price: Number(listing.data.listedPrice ?? product.price_min),
      currency: product.currency || 'USD',
      main_image: product.main_image,
      sku: product.model_number,
      tags: product.tags,
      origin_country: product.origin_country,
      vendor: user.company_name || user.full_name || "Axe's Era Trade HUB",
      external_id: listing.data.externalId ? String(listing.data.externalId) : undefined,
    }
  )

  if (pushRes.resolved_access_token) {
    setTransientCreds(user.uid, storeId, { access_token: pushRes.resolved_access_token })
  }

  if (pushRes.success) {
    const patch: Record<string, unknown> = { syncStatus: 'synced', errorMessage: '' }
    if (pushRes.external_id) patch.externalId = clamp(pushRes.external_id, 128)
    if (pushRes.external_url) patch.externalUrl = clamp(pushRes.external_url, 500)
    await fsUpdateDoc(`users/${user.uid}/productListings/${id}`, patch, ['updatedAt'], idToken)
    return c.json({ success: true, result: pushRes })
  }

  await fsUpdateDoc(
    `users/${user.uid}/productListings/${id}`,
    { syncStatus: 'error', errorMessage: clamp(pushRes.message || 'Sync failed', 500) },
    ['updatedAt'],
    idToken
  )
  return c.json({ success: false, result: pushRes }, 400)
})

// DELETE /api/listings/:id
api.delete('/:id', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const id = sanitizeDocId(c.req.param('id'))
  const existing = await fsGetDoc(`users/${user.uid}/productListings/${id}`, idToken).catch(() => null)
  if (!existing) return c.json({ error: 'Listing not found' }, 404)

  await fsDeleteDoc(`users/${user.uid}/productListings/${id}`, idToken)
  return c.json({ success: true })
})

export default api
