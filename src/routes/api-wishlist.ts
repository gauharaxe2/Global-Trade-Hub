import { Hono } from 'hono'
import {
  fsCreateDoc,
  fsDeleteDoc,
  fsGetDoc,
  fsRunQuery,
  listActiveProducts,
  normalizeId,
  sanitizeDocId,
} from '../lib/firestore-data'
import type { AppBindings, AppVariables } from '../lib/middleware'

const api = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

api.get('/', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ items: [] })

  const [docs, products] = await Promise.all([
    fsRunQuery({ parentPath: `users/${user.uid}`, collectionId: 'wishlistItems', limit: 200, idToken }).catch(() => []),
    listActiveProducts(),
  ])
  const prodMap = new Map(products.map((p) => [String(p.id), p]))

  const items = docs
    .sort((a, b) => String(b.data.createdAt || '').localeCompare(String(a.data.createdAt || '')))
    .map((d) => {
      const p = prodMap.get(String(d.data.productId))
      if (!p) return null
      return {
        wishlist_id: normalizeId(d._id),
        product_id: p.id,
        title: p.title,
        slug: p.slug,
        main_image: p.main_image,
        price_min: p.price_min,
        price_max: p.price_max,
        currency: p.currency,
        rating: p.rating,
      }
    })
    .filter(Boolean)

  return c.json({ items })
})

api.post('/', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)
  const body = await c.req.json().catch(() => null)
  if (!body || !body.product_id) return c.json({ error: 'product_id required' }, 400)

  const productId = sanitizeDocId(body.product_id)
  const path = `users/${user.uid}/wishlistItems/${productId}`

  const existing = await fsGetDoc(path, idToken).catch(() => null)
  if (existing) {
    await fsDeleteDoc(path, idToken)
    return c.json({ success: true, wishlisted: false })
  }

  try {
    await fsCreateDoc(path, { userId: user.uid, productId }, ['createdAt'], idToken)
    return c.json({ success: true, wishlisted: true })
  } catch (err: any) {
    return c.json({
      error: err?.message?.includes('PERMISSION_DENIED')
        ? 'Catalog product is not yet synced to Firestore. Sign in as admin to sync the initial catalog.'
        : err?.message || 'Failed to save wishlist item',
    }, 400)
  }
})

api.delete('/:id', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)
  const id = sanitizeDocId(c.req.param('id'))
  await fsDeleteDoc(`users/${user.uid}/wishlistItems/${id}`, idToken)
  return c.json({ success: true })
})

export default api
