import { Hono } from 'hono'
import type { AppBindings, AppVariables } from '../lib/middleware'
import {
  fsCreateDoc,
  fsDeleteDoc,
  fsGetDoc,
  fsRunQuery,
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
        store_connection_id: normalizeId(d.data.storeConnectionId),
        external_id: d.data.externalId ? String(d.data.externalId) : null,
        external_url: d.data.externalUrl ? String(d.data.externalUrl) : null,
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
