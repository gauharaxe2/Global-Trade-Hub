import { Hono } from 'hono'
import { testStoreConnection, pushProductToStore, PLATFORM_META, ALL_PLATFORMS } from '../lib/connectors'
import type { AppBindings, AppVariables } from '../lib/middleware'
import {
  clamp,
  fsCommit,
  fsCreateDoc,
  fsGetDoc,
  fsRunQuery,
  fsUpdateDoc,
  generateNumericId,
  getProductById,
  normalizeId,
  sanitizeDocId,
} from '../lib/firestore-data'
import { FirestoreApiError, type FsCommitWrite } from '../lib/firestore-rest'

const api = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

// Store API credentials are intentionally NOT persisted to Firestore (per firebase-blueprint.json & firestore.rules).
// They are held transiently in memory for the current server session only.
interface TransientStoreCreds {
  api_key?: string
  api_secret?: string
  access_token?: string
}
const transientCreds = new Map<string, TransientStoreCreds>()

function credKey(uid: string, storeId: string) {
  return `${uid}:${storeId}`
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
    .map((d) => ({
      id: normalizeId(d._id),
      platform: String(d.data.platform || ''),
      store_name: String(d.data.storeName || ''),
      store_url: d.data.storeUrl ? String(d.data.storeUrl) : null,
      status: String(d.data.status || 'disconnected'),
      last_synced_at: String(d.data.updatedAt || d.data.createdAt || ''),
      last_sync_result: d.data.lastSyncResult ? String(d.data.lastSyncResult) : null,
      products_synced_count: Number(d.data.productsSyncedCount ?? 0),
      created_at: String(d.data.createdAt || new Date().toISOString()),
    }))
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

  const testResult = await testStoreConnection(body.platform, {
    store_url: body.store_url,
    api_key: body.api_key,
    api_secret: body.api_secret,
    access_token: body.access_token,
  })

  const storeId = generateNumericId()
  const docData: Record<string, unknown> = {
    userId: user.uid,
    platform: body.platform,
    storeName: clamp(body.store_name, 160),
    status: testResult.success ? 'connected' : 'error',
    lastSyncResult: clamp(testResult.message || '', 500),
    productsSyncedCount: 0,
  }
  if (body.store_url) docData.storeUrl = clamp(body.store_url, 300)

  try {
    await fsCreateDoc(
      `users/${user.uid}/storeConnections/${storeId}`,
      docData,
      ['createdAt', 'updatedAt'],
      idToken
    )

    if (body.api_key || body.api_secret || body.access_token) {
      transientCreds.set(credKey(user.uid, storeId), {
        api_key: body.api_key || undefined,
        api_secret: body.api_secret || undefined,
        access_token: body.access_token || undefined,
      })
    }

    return c.json({
      success: true,
      id: normalizeId(storeId),
      connection_test: testResult,
    })
  } catch (err: any) {
    if (err instanceof FirestoreApiError) {
      return c.json({ error: err.message }, err.status === 403 ? 403 : 400)
    }
    return c.json({ error: err?.message || 'Failed to save store connection' }, 500)
  }
})

// POST /api/stores/:id/test - re-test an existing connection
api.post('/:id/test', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const id = sanitizeDocId(c.req.param('id'))
  const storeDoc = await fsGetDoc(`users/${user.uid}/storeConnections/${id}`, idToken).catch(() => null)
  if (!storeDoc) return c.json({ error: 'Store connection not found' }, 404)

  const creds = transientCreds.get(credKey(user.uid, id)) || {}
  const testResult = await testStoreConnection(String(storeDoc.data.platform), {
    store_url: storeDoc.data.storeUrl ? String(storeDoc.data.storeUrl) : undefined,
    ...creds,
  })

  await fsUpdateDoc(
    `users/${user.uid}/storeConnections/${id}`,
    {
      status: testResult.success ? 'connected' : 'error',
      lastSyncResult: clamp(testResult.message || '', 500),
    },
    ['updatedAt'],
    idToken
  )

  return c.json({ connection_test: testResult })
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

  const creds = transientCreds.get(credKey(user.uid, id)) || {}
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
      }
    )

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
