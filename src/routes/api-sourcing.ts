import { Hono } from 'hono'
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
  listSuppliers,
  nonNeg,
  normalizeId,
  sanitizeDocId,
} from '../lib/firestore-data'
import { FirestoreApiError } from '../lib/firestore-rest'

const api = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

// GET /api/sourcing - current user's sourced/saved product list
api.get('/', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const [docs, suppliers] = await Promise.all([
    fsRunQuery({
      parentPath: `users/${user.uid}`,
      collectionId: 'sourcedProducts',
      limit: 200,
      idToken,
    }),
    listSuppliers(),
  ])
  const supMap = new Map(suppliers.map((s) => [String(s.id), s]))

  const sourced = (
    await Promise.all(
      docs.map(async (d) => {
        const product = await getProductById(d.data.productId, idToken).catch(() => null)
        if (!product) return null
        const sup = supMap.get(String(product.supplier_id))
        return {
          id: normalizeId(d._id),
          user_id: user.uid,
          product_id: product.id,
          custom_title: d.data.customTitle ? String(d.data.customTitle) : null,
          custom_price: d.data.customPrice != null ? Number(d.data.customPrice) : null,
          notes: d.data.notes ? String(d.data.notes) : null,
          status: String(d.data.status || 'saved'),
          store_connection_id: d.data.storeConnectionId ? normalizeId(d.data.storeConnectionId) : null,
          created_at: String(d.data.createdAt || new Date().toISOString()),
          title: product.title,
          slug: product.slug,
          main_image: product.main_image,
          price_min: product.price_min,
          price_max: product.price_max,
          currency: product.currency,
          min_order_qty: product.min_order_qty,
          unit: product.unit,
          supplier_name: sup?.company_name || 'Global Supplier',
          supplier_country: sup?.country || product.origin_country || 'Global',
        }
      })
    )
  )
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))

  return c.json({ sourced })
})

// POST /api/sourcing - save a product to sourcing list
api.post('/', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const body = await c.req.json().catch(() => null)
  if (!body || !body.product_id) return c.json({ error: 'product_id required' }, 400)

  const productId = sanitizeDocId(body.product_id)
  const product = await getProductById(productId, idToken)
  if (!product) return c.json({ error: 'Product not found' }, 404)

  const existing = await fsRunQuery({
    parentPath: `users/${user.uid}`,
    collectionId: 'sourcedProducts',
    where: [{ field: 'productId', op: 'EQUAL', value: productId }],
    limit: 1,
    idToken,
  }).catch(() => [])
  if (existing.length > 0) {
    return c.json({ error: 'Already in your sourcing list' }, 409)
  }

  const sourcedId = generateNumericId()
  const data: Record<string, unknown> = {
    userId: user.uid,
    productId,
    status: 'saved',
  }
  if (body.custom_title) data.customTitle = clamp(body.custom_title, 200)
  if (body.custom_price !== undefined && body.custom_price !== null && body.custom_price !== '') {
    data.customPrice = nonNeg(body.custom_price, 0)
  }
  if (body.notes) data.notes = clamp(body.notes, 1000)

  try {
    await fsCreateDoc(`users/${user.uid}/sourcedProducts/${sourcedId}`, data, ['createdAt', 'updatedAt'], idToken)
    return c.json({ success: true, id: normalizeId(sourcedId) })
  } catch (err: any) {
    if (err instanceof FirestoreApiError) {
      return c.json({ error: err.message }, err.status === 403 ? 403 : 400)
    }
    return c.json({ error: 'Failed to add to sourcing list' }, 500)
  }
})

// PUT /api/sourcing/:id
api.put('/:id', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const id = sanitizeDocId(c.req.param('id'))
  const body = await c.req.json().catch(() => null)
  if (!id || !body) return c.json({ error: 'Invalid body' }, 400)

  const patch: Record<string, unknown> = {}
  if (body.custom_title !== undefined) patch.customTitle = clamp(body.custom_title || '', 200)
  if (body.custom_price !== undefined && body.custom_price !== null && body.custom_price !== '') {
    patch.customPrice = nonNeg(body.custom_price, 0)
  }
  if (body.notes !== undefined) patch.notes = clamp(body.notes || '', 1000)

  if (Object.keys(patch).length === 0) return c.json({ error: 'No fields to update' }, 400)

  await fsUpdateDoc(`users/${user.uid}/sourcedProducts/${id}`, patch, ['updatedAt'], idToken)
  return c.json({ success: true })
})

// DELETE /api/sourcing/:id
api.delete('/:id', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const id = sanitizeDocId(c.req.param('id'))
  await fsDeleteDoc(`users/${user.uid}/sourcedProducts/${id}`, idToken)
  return c.json({ success: true })
})

// POST /api/sourcing/:id/import - import a sourced product to a connected store
api.post('/:id/import', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const id = sanitizeDocId(c.req.param('id'))
  const body = await c.req.json().catch(() => null)
  if (!id || !body || !body.store_connection_id) {
    return c.json({ error: 'store_connection_id required' }, 400)
  }

  const storeConnectionId = sanitizeDocId(body.store_connection_id)
  const [sourcedDoc, storeDoc] = await Promise.all([
    fsGetDoc(`users/${user.uid}/sourcedProducts/${id}`, idToken).catch(() => null),
    fsGetDoc(`users/${user.uid}/storeConnections/${storeConnectionId}`, idToken).catch(() => null),
  ])
  if (!sourcedDoc) return c.json({ error: 'Sourced product not found' }, 404)
  if (!storeDoc) return c.json({ error: 'Store connection not found' }, 404)

  const productId = sanitizeDocId(sourcedDoc.data.productId)
  const existing = await fsRunQuery({
    parentPath: `users/${user.uid}`,
    collectionId: 'productListings',
    where: [
      { field: 'storeConnectionId', op: 'EQUAL', value: storeConnectionId },
      { field: 'productId', op: 'EQUAL', value: productId },
    ],
    limit: 1,
    idToken,
  }).catch(() => [])
  if (existing.length > 0) {
    return c.json({ error: 'This product is already listed on that store.' }, 409)
  }

  const product = await getProductById(productId, idToken).catch(() => null)
  const listingId = generateNumericId()

  try {
    await fsCreateDoc(
      `users/${user.uid}/productListings/${listingId}`,
      {
        userId: user.uid,
        productId,
        storeConnectionId,
        listedPrice: nonNeg(sourcedDoc.data.customPrice ?? product?.price_min ?? 0, 0),
        syncStatus: 'pending',
      },
      ['createdAt', 'updatedAt'],
      idToken
    )

    await fsUpdateDoc(
      `users/${user.uid}/sourcedProducts/${id}`,
      {
        status: 'imported',
        storeConnectionId,
      },
      ['updatedAt'],
      idToken
    )

    return c.json({ success: true, listing_id: normalizeId(listingId) })
  } catch (err: any) {
    if (err instanceof FirestoreApiError) {
      return c.json({ error: err.message }, err.status === 403 ? 403 : 400)
    }
    return c.json({ error: 'Failed to import' }, 500)
  }
})

export default api
