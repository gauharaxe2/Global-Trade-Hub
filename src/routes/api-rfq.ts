import { Hono } from 'hono'

type Bindings = { DB: D1Database }
const api = new Hono<{ Bindings: Bindings }>()

// GET /api/rfq - list open RFQs (for suppliers to browse) or buyer's own RFQs
api.get('/', async (c) => {
  const user = c.get('user')
  const mine = c.req.query('mine')

  if (mine === '1' && user) {
    const { results } = await c.env.DB.prepare(
      `SELECT r.*, c.name as category_name FROM rfqs r LEFT JOIN categories c ON c.id = r.category_id
       WHERE r.buyer_id = ? ORDER BY r.created_at DESC`
    )
      .bind(user.id)
      .all()
    return c.json({ rfqs: results })
  }

  const page = parseInt(c.req.query('page') || '1')
  const limit = Math.min(parseInt(c.req.query('limit') || '20'), 60)
  const offset = (page - 1) * limit

  const { results } = await c.env.DB.prepare(
    `SELECT r.*, c.name as category_name, u.company_name as buyer_company, u.country as buyer_country
     FROM rfqs r LEFT JOIN categories c ON c.id = r.category_id JOIN users u ON u.id = r.buyer_id
     WHERE r.status = 'open' ORDER BY r.created_at DESC LIMIT ? OFFSET ?`
  )
    .bind(limit, offset)
    .all()

  const countRes = await c.env.DB.prepare(`SELECT COUNT(*) as total FROM rfqs WHERE status='open'`).first()

  return c.json({ rfqs: results, total: countRes?.total || 0 })
})

// GET /api/rfq/:id
api.get('/:id', async (c) => {
  const id = parseInt(c.req.param('id'))
  const rfq = await c.env.DB.prepare(
    `SELECT r.*, c.name as category_name, u.company_name as buyer_company, u.full_name as buyer_name, u.country as buyer_country
     FROM rfqs r LEFT JOIN categories c ON c.id = r.category_id JOIN users u ON u.id = r.buyer_id WHERE r.id = ?`
  )
    .bind(id)
    .first()
  if (!rfq) return c.json({ error: 'RFQ not found' }, 404)

  const { results: quotes } = await c.env.DB.prepare(
    `SELECT q.*, s.company_name as supplier_name, s.slug as supplier_slug, s.verified_badge, s.rating, s.country as supplier_country
     FROM rfq_quotes q JOIN suppliers s ON s.id = q.supplier_id WHERE q.rfq_id = ? ORDER BY q.created_at DESC`
  )
    .bind(id)
    .all()

  return c.json({ rfq, quotes })
})

// POST /api/rfq - create RFQ (buyer/dropshipper)
api.post('/', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)

  const body = await c.req.json().catch(() => null)
  if (!body || !body.title || !body.quantity) return c.json({ error: 'title and quantity required' }, 400)

  const result = await c.env.DB.prepare(
    `INSERT INTO rfqs (buyer_id, title, category_id, description, quantity, unit, target_price, budget_max, destination_country, deadline)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      user.id, body.title, body.category_id || null, body.description || '', body.quantity,
      body.unit || 'piece', body.target_price || null, body.budget_max || null,
      body.destination_country || user.country || '', body.deadline || null
    )
    .run()

  return c.json({ success: true, id: result.meta.last_row_id })
})

// POST /api/rfq/:id/quotes - supplier submits a quote
api.post('/:id/quotes', async (c) => {
  const user = c.get('user')
  if (!user || !['manufacturer', 'wholesaler'].includes(user.role)) {
    return c.json({ error: 'Seller account required' }, 403)
  }
  const rfqId = parseInt(c.req.param('id'))
  const supplier = await c.env.DB.prepare('SELECT id FROM suppliers WHERE user_id = ?').bind(user.id).first()
  if (!supplier) return c.json({ error: 'Supplier profile not found' }, 404)

  const body = await c.req.json().catch(() => null)
  if (!body || !body.price) return c.json({ error: 'price required' }, 400)

  await c.env.DB.prepare(
    `INSERT INTO rfq_quotes (rfq_id, supplier_id, price, lead_time, message) VALUES (?, ?, ?, ?, ?)`
  )
    .bind(rfqId, supplier.id, body.price, body.lead_time || '', body.message || '')
    .run()

  await c.env.DB.prepare('UPDATE rfqs SET quotes_count = quotes_count + 1 WHERE id = ?').bind(rfqId).run()

  return c.json({ success: true })
})

export default api
