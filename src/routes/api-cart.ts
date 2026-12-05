import { Hono } from 'hono'
import {
  fsCreateDoc,
  fsDeleteDoc,
  fsGetDoc,
  fsRunQuery,
  fsUpdateDoc,
  getProductById,
  listActiveProducts,
  listSuppliers,
  normalizeId,
  sanitizeDocId,
} from '../lib/firestore-data'
import type { AppBindings, AppVariables } from '../lib/middleware'

const api = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

api.get('/', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ items: [], subtotal: 0 })

  const [cartDocs, products, suppliers] = await Promise.all([
    fsRunQuery({ parentPath: `users/${user.uid}`, collectionId: 'cartItems', limit: 100, idToken }).catch(() => []),
    listActiveProducts(),
    listSuppliers(),
  ])

  const prodMap = new Map(products.map((p) => [String(p.id), p]))
  const supMap = new Map(suppliers.map((s) => [String(s.id), s]))

  const items = cartDocs
    .sort((a, b) => String(b.data.createdAt || '').localeCompare(String(a.data.createdAt || '')))
    .map((d) => {
      const p = prodMap.get(String(d.data.productId))
      if (!p) return null
      const s = supMap.get(String(p.supplier_id))
      return {
        cart_id: normalizeId(d._id),
        quantity: Number(d.data.quantity || 1),
        product_id: p.id,
        title: p.title,
        slug: p.slug,
        main_image: p.main_image,
        price_min: p.price_min,
        price_max: p.price_max,
        currency: p.currency,
        min_order_qty: p.min_order_qty,
        unit: p.unit,
        supplier_id: p.supplier_id,
        supplier_name: s?.company_name || 'Global Supplier',
      }
    })
    .filter(Boolean) as any[]

  const subtotal = items.reduce((sum, item) => sum + item.price_min * item.quantity, 0)
  return c.json({ items, subtotal })
})

api.post('/', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const body = await c.req.json().catch(() => null)
  if (!body || !body.product_id) return c.json({ error: 'product_id required' }, 400)

  const productId = sanitizeDocId(body.product_id)
  const product = await getProductById(productId, idToken)
  if (!product) return c.json({ error: 'Product not found' }, 404)

  const qty = Math.max(Math.floor(Number(body.quantity || product.min_order_qty)), product.min_order_qty, 1)
  const itemPath = `users/${user.uid}/cartItems/${productId}`

  try {
    const existing = await fsGetDoc(itemPath, idToken).catch(() => null)
    if (existing) {
      await fsUpdateDoc(itemPath, { quantity: qty }, [], idToken)
    } else {
      await fsCreateDoc(
        itemPath,
        { userId: user.uid, productId, quantity: qty },
        ['createdAt'],
        idToken
      )
    }

    const all = await fsRunQuery({ parentPath: `users/${user.uid}`, collectionId: 'cartItems', limit: 100, idToken }).catch(() => [])
    return c.json({ success: true, cart_count: all.length })
  } catch (err: any) {
    return c.json({
      error: err?.message?.includes('PERMISSION_DENIED')
        ? 'Catalog product is not yet synced to Firestore. Sign in as admin to sync the initial catalog.'
        : err?.message || 'Failed to update cart',
    }, 400)
  }
})

api.put('/:id', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)
  const id = sanitizeDocId(c.req.param('id'))
  const body = await c.req.json().catch(() => null)
  if (!body || !body.quantity) return c.json({ error: 'quantity required' }, 400)

  await fsUpdateDoc(
    `users/${user.uid}/cartItems/${id}`,
    { quantity: Math.max(1, Math.floor(Number(body.quantity))) },
    [],
    idToken
  )
  return c.json({ success: true })
})

api.delete('/:id', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)
  const id = sanitizeDocId(c.req.param('id'))
  await fsDeleteDoc(`users/${user.uid}/cartItems/${id}`, idToken)
  return c.json({ success: true })
})

api.get('/count', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ count: 0 })
  const docs = await fsRunQuery({ parentPath: `users/${user.uid}`, collectionId: 'cartItems', limit: 100, idToken }).catch(() => [])
  return c.json({ count: docs.length })
})

export default api
