import { Hono } from 'hono'

type Bindings = { DB: D1Database }
const api = new Hono<{ Bindings: Bindings }>()

function isSeller(role: string) {
  return role === 'manufacturer' || role === 'wholesaler'
}

// GET /api/messages/conversations - list conversations for current user
api.get('/conversations', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)

  let sql: string
  if (isSeller(user.role)) {
    sql = `SELECT co.*, u.full_name as buyer_name, u.company_name as buyer_company, u.avatar_url as buyer_avatar
           FROM conversations co JOIN users u ON u.id = co.buyer_id
           WHERE co.seller_user_id = ? ORDER BY co.last_message_at DESC`
  } else {
    sql = `SELECT co.*, u.full_name as seller_name, s.company_name as seller_company, s.slug as seller_slug
           FROM conversations co JOIN users u ON u.id = co.seller_user_id
           LEFT JOIN suppliers s ON s.id = co.supplier_id
           WHERE co.buyer_id = ? ORDER BY co.last_message_at DESC`
  }
  const { results } = await c.env.DB.prepare(sql).bind(user.id).all()
  return c.json({ conversations: results, is_seller: isSeller(user.role) })
})

// GET /api/messages/unread-count
api.get('/unread-count', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ count: 0 })
  const col = isSeller(user.role) ? 'seller_unread' : 'buyer_unread'
  const idCol = isSeller(user.role) ? 'seller_user_id' : 'buyer_id'
  const row = await c.env.DB.prepare(
    `SELECT COALESCE(SUM(${col}),0) as cnt FROM conversations WHERE ${idCol} = ?`
  )
    .bind(user.id)
    .first()
  return c.json({ count: row?.cnt || 0 })
})

// POST /api/messages/start - start (or reuse) a conversation with a supplier, optionally about a product
// body: { supplier_id, product_id?, message }
api.post('/start', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)

  const body = await c.req.json().catch(() => null)
  if (!body || !body.supplier_id || !body.message) return c.json({ error: 'supplier_id and message required' }, 400)

  const supplier = await c.env.DB.prepare('SELECT id, user_id, company_name FROM suppliers WHERE id = ?')
    .bind(body.supplier_id)
    .first()
  if (!supplier) return c.json({ error: 'Supplier not found' }, 404)
  if (supplier.user_id === user.id) return c.json({ error: 'Cannot message yourself' }, 400)

  let convo = await c.env.DB.prepare(
    `SELECT * FROM conversations WHERE buyer_id = ? AND seller_user_id = ? AND (product_id = ? OR (product_id IS NULL AND ? IS NULL))`
  )
    .bind(user.id, supplier.user_id, body.product_id || null, body.product_id || null)
    .first()

  let conversationId: number
  if (convo) {
    conversationId = convo.id as number
    await c.env.DB.prepare(
      `UPDATE conversations SET last_message = ?, last_message_at = CURRENT_TIMESTAMP, seller_unread = seller_unread + 1 WHERE id = ?`
    )
      .bind(body.message.slice(0, 200), conversationId)
      .run()
  } else {
    const result = await c.env.DB.prepare(
      `INSERT INTO conversations (buyer_id, seller_user_id, supplier_id, product_id, subject, last_message, seller_unread)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    )
      .bind(user.id, supplier.user_id, supplier.id, body.product_id || null, body.subject || `Inquiry to ${supplier.company_name}`, body.message.slice(0, 200))
      .run()
    conversationId = result.meta.last_row_id as number
  }

  await c.env.DB.prepare(`INSERT INTO conversation_messages (conversation_id, sender_id, body) VALUES (?, ?, ?)`)
    .bind(conversationId, user.id, body.message)
    .run()

  return c.json({ success: true, conversation_id: conversationId })
})

// GET /api/messages/:id - conversation thread
api.get('/:id', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)
  const id = parseInt(c.req.param('id'))

  const convo = await c.env.DB.prepare(
    `SELECT co.*, bu.full_name as buyer_name, bu.company_name as buyer_company,
            su.full_name as seller_name, s.company_name as seller_company, s.slug as seller_slug,
            p.title as product_title, p.slug as product_slug
     FROM conversations co
     JOIN users bu ON bu.id = co.buyer_id
     JOIN users su ON su.id = co.seller_user_id
     LEFT JOIN suppliers s ON s.id = co.supplier_id
     LEFT JOIN products p ON p.id = co.product_id
     WHERE co.id = ?`
  )
    .bind(id)
    .first()

  if (!convo) return c.json({ error: 'Conversation not found' }, 404)
  if (convo.buyer_id !== user.id && convo.seller_user_id !== user.id) return c.json({ error: 'Access denied' }, 403)

  // Mark read for current side
  const unreadCol = user.id === convo.buyer_id ? 'buyer_unread' : 'seller_unread'
  await c.env.DB.prepare(`UPDATE conversations SET ${unreadCol} = 0 WHERE id = ?`).bind(id).run()

  const { results: messages } = await c.env.DB.prepare(
    `SELECT cm.*, u.full_name as sender_name FROM conversation_messages cm JOIN users u ON u.id = cm.sender_id
     WHERE cm.conversation_id = ? ORDER BY cm.created_at ASC`
  )
    .bind(id)
    .all()

  return c.json({ conversation: convo, messages })
})

// POST /api/messages/:id/reply
api.post('/:id/reply', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)
  const id = parseInt(c.req.param('id'))
  const body = await c.req.json().catch(() => null)
  if (!body || !body.message) return c.json({ error: 'message required' }, 400)

  const convo = await c.env.DB.prepare('SELECT * FROM conversations WHERE id = ?').bind(id).first()
  if (!convo) return c.json({ error: 'Conversation not found' }, 404)
  if (convo.buyer_id !== user.id && convo.seller_user_id !== user.id) return c.json({ error: 'Access denied' }, 403)

  await c.env.DB.prepare(`INSERT INTO conversation_messages (conversation_id, sender_id, body) VALUES (?, ?, ?)`)
    .bind(id, user.id, body.message)
    .run()

  const otherUnreadCol = user.id === convo.buyer_id ? 'seller_unread' : 'buyer_unread'
  await c.env.DB.prepare(
    `UPDATE conversations SET last_message = ?, last_message_at = CURRENT_TIMESTAMP, ${otherUnreadCol} = ${otherUnreadCol} + 1 WHERE id = ?`
  )
    .bind(body.message.slice(0, 200), id)
    .run()

  return c.json({ success: true })
})

export default api
