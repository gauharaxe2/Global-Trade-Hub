import { Hono } from 'hono'
import type { AppBindings, AppVariables } from '../lib/middleware'
import {
  clamp,
  fsCreateDoc,
  fsGetDoc,
  fsUpdateDoc,
  generateNumericId,
  getRfqWithQuotes,
  getSupplierByOwnerUid,
  listCategories,
  listOpenRfqs,
  listUserRfqs,
  nonNeg,
  normalizeId,
  sanitizeDocId,
} from '../lib/firestore-data'
import { FirestoreApiError } from '../lib/firestore-rest'

const api = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

// GET /api/rfq - list open RFQs or buyer's own RFQs
api.get('/', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  const mine = c.req.query('mine')

  const categories = await listCategories()
  const catMap = new Map(categories.map((cat) => [String(cat.id), cat.name]))

  if (mine === '1' && user && idToken) {
    const rows = await listUserRfqs(user.uid, idToken)
    return c.json({
      rfqs: rows.map((r) => ({
        ...r,
        category_name: r.category_id != null ? catMap.get(String(r.category_id)) || null : null,
      })),
    })
  }

  const page = Math.max(1, parseInt(c.req.query('page') || '1') || 1)
  const limit = Math.min(Math.max(1, parseInt(c.req.query('limit') || '20') || 20), 60)
  const offset = (page - 1) * limit

  const all = await listOpenRfqs()
  const slice = all.slice(offset, offset + limit).map((r) => ({
    ...r,
    category_name: r.category_id != null ? catMap.get(String(r.category_id)) || null : null,
  }))

  return c.json({ rfqs: slice, total: all.length })
})

// GET /api/rfq/:id
api.get('/:id', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  const id = sanitizeDocId(c.req.param('id'))
  if (!id) return c.json({ error: 'RFQ not found' }, 404)

  const result = await getRfqWithQuotes(id, idToken, user?.uid)
  if (!result) return c.json({ error: 'RFQ not found' }, 404)

  return c.json(result)
})

// POST /api/rfq - create RFQ (buyer/dropshipper)
api.post('/', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const body = await c.req.json().catch(() => null)
  if (!body || !body.title || !body.quantity) {
    return c.json({ error: 'title and quantity required' }, 400)
  }

  const qty = Math.max(1, Math.floor(Number(body.quantity)))
  if (!Number.isFinite(qty) || qty < 1) return c.json({ error: 'Valid quantity required' }, 400)

  const rfqId = generateNumericId()
  const data: Record<string, unknown> = {
    id: rfqId,
    buyerUid: user.uid,
    title: clamp(body.title, 200),
    description: clamp(body.description || '', 4000),
    quantity: qty,
    unit: clamp(body.unit || 'piece', 40),
    destinationCountry: clamp(body.destination_country || user.country || '', 80),
    status: 'open',
    quotesCount: 0,
  }
  if (body.category_id) data.categoryId = sanitizeDocId(body.category_id)
  if (body.target_price !== undefined && body.target_price !== null && body.target_price !== '') {
    data.targetPrice = nonNeg(body.target_price, 0)
  }
  if (body.budget_max !== undefined && body.budget_max !== null && body.budget_max !== '') {
    data.budgetMax = nonNeg(body.budget_max, 0)
  }

  try {
    await fsCreateDoc(`rfqs/${rfqId}`, data, ['createdAt', 'updatedAt'], idToken)
    return c.json({ success: true, id: normalizeId(rfqId) })
  } catch (err: any) {
    if (err instanceof FirestoreApiError) {
      return c.json({ error: err.message }, err.status === 403 ? 403 : 400)
    }
    return c.json({ error: err?.message || 'Failed to create RFQ' }, 500)
  }
})

// POST /api/rfq/:id/quotes - supplier submits a quote
api.post('/:id/quotes', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken || !['manufacturer', 'wholesaler'].includes(user.role)) {
    return c.json({ error: 'Seller account required' }, 403)
  }

  const rfqId = sanitizeDocId(c.req.param('id'))
  if (!rfqId) return c.json({ error: 'Invalid RFQ ID' }, 400)

  const supplier = await getSupplierByOwnerUid(user.uid, idToken)
  if (!supplier) return c.json({ error: 'Supplier profile not found' }, 404)

  const body = await c.req.json().catch(() => null)
  if (!body || body.price === undefined || body.price === null || body.price === '') {
    return c.json({ error: 'price required' }, 400)
  }

  const rfqDoc = await fsGetDoc(`rfqs/${rfqId}`, idToken).catch(() => null)
  if (!rfqDoc) return c.json({ error: 'RFQ not found in Firestore' }, 404)
  if (rfqDoc.data.status !== 'open') return c.json({ error: 'RFQ is no longer open' }, 400)

  const quoteId = generateNumericId()
  const quoteData: Record<string, unknown> = {
    rfqId,
    buyerUid: String(rfqDoc.data.buyerUid),
    supplierId: String(supplier.id),
    supplierUid: user.uid,
    price: nonNeg(body.price, 0),
    status: 'pending',
  }
  if (body.lead_time) quoteData.leadTime = clamp(body.lead_time, 80)
  if (body.message) quoteData.message = clamp(body.message, 2000)

  try {
    await fsCreateDoc(`rfqs/${rfqId}/quotes/${quoteId}`, quoteData, ['createdAt'], idToken)
    if (user.is_admin) {
      const nextCount = Number(rfqDoc.data.quotesCount ?? 0) + 1
      await fsUpdateDoc(`rfqs/${rfqId}`, { quotesCount: nextCount }, ['updatedAt'], idToken).catch(() => {})
    }
    return c.json({ success: true, id: normalizeId(quoteId) })
  } catch (err: any) {
    if (err instanceof FirestoreApiError) {
      return c.json({ error: err.message }, err.status === 403 ? 403 : 400)
    }
    return c.json({ error: err?.message || 'Failed to submit quote' }, 500)
  }
})

export default api
