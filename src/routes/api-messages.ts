import { Hono } from 'hono'
import type { AppBindings, AppVariables } from '../lib/middleware'
import {
  clamp,
  fsCreateDoc,
  fsGetDoc,
  fsRunQuery,
  fsUpdateDoc,
  generateNumericId,
  getProductById,
  listSuppliers,
  normalizeId,
  sanitizeDocId,
} from '../lib/firestore-data'
import { FirestoreApiError } from '../lib/firestore-rest'

const api = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

function isSellerRole(role: string) {
  return role === 'manufacturer' || role === 'wholesaler'
}

// GET /api/messages/conversations - list conversations for current user
api.get('/conversations', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const seller = isSellerRole(user.role)
  const whereField = seller ? 'sellerUid' : 'buyerUid'

  try {
    const [docs, suppliers] = await Promise.all([
      fsRunQuery({
        collectionId: 'conversations',
        where: [{ field: whereField, op: 'EQUAL', value: user.uid }],
        limit: 100,
        idToken,
      }),
      listSuppliers(),
    ])
    const supMap = new Map(suppliers.map((s) => [String(s.id), s]))
    const profileCache = new Map<string, { fullName: string; companyName: string }>()

    const getProf = async (uid: string) => {
      if (!uid) return { fullName: 'Trade Member', companyName: '' }
      const hit = profileCache.get(uid)
      if (hit) return hit
      const p = await fsGetDoc(`userProfiles/${uid}`, idToken).catch(() => null)
      const val = {
        fullName: String(p?.data?.fullName || 'Trade Member'),
        companyName: String(p?.data?.companyName || ''),
      }
      profileCache.set(uid, val)
      return val
    }

    const conversations = await Promise.all(
      docs.map(async (d) => {
        const buyerUid = String(d.data.buyerUid || '')
        const sellerUid = String(d.data.sellerUid || '')
        const sup = d.data.supplierId ? supMap.get(String(d.data.supplierId)) : undefined
        const other = seller ? await getProf(buyerUid) : await getProf(sellerUid)
        return {
          id: normalizeId(d.data.id ?? d._id),
          buyer_id: buyerUid,
          seller_user_id: sellerUid,
          supplier_id: d.data.supplierId ? normalizeId(d.data.supplierId) : null,
          product_id: d.data.productId ? normalizeId(d.data.productId) : null,
          subject: String(d.data.subject || 'Trade Inquiry'),
          last_message: String(d.data.lastMessage || ''),
          last_message_at: String(d.data.updatedAt || d.data.createdAt || new Date().toISOString()),
          buyer_unread: Number(d.data.buyerUnread ?? 0),
          seller_unread: Number(d.data.sellerUnread ?? 0),
          ...(seller
            ? { buyer_name: other.fullName, buyer_company: other.companyName, buyer_avatar: null }
            : {
                seller_name: other.fullName,
                seller_company: sup?.company_name || other.companyName || 'Global Supplier',
                seller_slug: sup?.slug || '',
              }),
        }
      })
    )

    conversations.sort((a, b) => b.last_message_at.localeCompare(a.last_message_at))
    return c.json({ conversations, is_seller: seller })
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to load conversations' }, 500)
  }
})

// GET /api/messages/unread-count
api.get('/unread-count', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ count: 0 })

  const seller = isSellerRole(user.role)
  try {
    const docs = await fsRunQuery({
      collectionId: 'conversations',
      where: [{ field: seller ? 'sellerUid' : 'buyerUid', op: 'EQUAL', value: user.uid }],
      limit: 100,
      idToken,
    })
    const field = seller ? 'sellerUnread' : 'buyerUnread'
    const count = docs.reduce((sum, d) => sum + Number(d.data[field] ?? 0), 0)
    return c.json({ count })
  } catch {
    return c.json({ count: 0 })
  }
})

// POST /api/messages/start - start (or reuse) a conversation with a supplier
api.post('/start', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const body = await c.req.json().catch(() => null)
  if (!body || !body.supplier_id || !body.message) {
    return c.json({ error: 'supplier_id and message required' }, 400)
  }

  const supplierId = sanitizeDocId(body.supplier_id)
  const supDoc = await fsGetDoc(`suppliers/${supplierId}`, idToken).catch(() => null)
  if (!supDoc) {
    return c.json(
      { error: 'Supplier not found in Firestore. Please sign in as admin first to seed the catalog.' },
      404
    )
  }

  const sellerUid = String(supDoc.data.ownerUid || '')
  const companyName = String(supDoc.data.companyName || 'Supplier')
  if (!sellerUid) return c.json({ error: 'Supplier owner not configured' }, 400)
  if (sellerUid === user.uid) return c.json({ error: 'Cannot message yourself' }, 400)

  const productId = body.product_id ? sanitizeDocId(body.product_id) : undefined
  const messageBody = clamp(body.message, 4000)
  const preview = clamp(messageBody, 200)

  try {
    const existing = await fsRunQuery({
      collectionId: 'conversations',
      where: [{ field: 'buyerUid', op: 'EQUAL', value: user.uid }],
      limit: 100,
      idToken,
    })

    const match = existing.find((d) => {
      const sameSeller = String(d.data.sellerUid) === sellerUid
      const existingProd = d.data.productId ? String(d.data.productId) : undefined
      return sameSeller && existingProd === productId
    })

    let conversationId: string
    if (match) {
      conversationId = match._id
      await fsUpdateDoc(
        `conversations/${conversationId}`,
        {
          lastMessage: preview,
          sellerUnread: Number(match.data.sellerUnread ?? 0) + 1,
        },
        ['updatedAt'],
        idToken
      )
    } else {
      conversationId = generateNumericId()
      const convoData: Record<string, unknown> = {
        id: conversationId,
        buyerUid: user.uid,
        sellerUid,
        supplierId,
        subject: clamp(body.subject || `Inquiry to ${companyName}`, 200),
        lastMessage: preview,
        buyerUnread: 0,
        sellerUnread: 1,
      }
      if (productId) convoData.productId = productId
      await fsCreateDoc(`conversations/${conversationId}`, convoData, ['createdAt', 'updatedAt'], idToken)
    }

    const msgId = generateNumericId()
    await fsCreateDoc(
      `conversations/${conversationId}/messages/${msgId}`,
      {
        conversationId,
        buyerUid: user.uid,
        sellerUid,
        senderUid: user.uid,
        body: messageBody,
      },
      ['createdAt'],
      idToken
    )

    return c.json({ success: true, conversation_id: normalizeId(conversationId) })
  } catch (err: any) {
    if (err instanceof FirestoreApiError) {
      return c.json({ error: err.message }, err.status === 403 ? 403 : 400)
    }
    return c.json({ error: err?.message || 'Failed to send message' }, 500)
  }
})

// GET /api/messages/:id - conversation thread
api.get('/:id', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const id = sanitizeDocId(c.req.param('id'))
  if (!id) return c.json({ error: 'Conversation not found' }, 404)

  try {
    const convoDoc = await fsGetDoc(`conversations/${id}`, idToken)
    if (!convoDoc) return c.json({ error: 'Conversation not found' }, 404)

    const buyerUid = String(convoDoc.data.buyerUid || '')
    const sellerUid = String(convoDoc.data.sellerUid || '')
    if (buyerUid !== user.uid && sellerUid !== user.uid && !user.is_admin) {
      return c.json({ error: 'Access denied' }, 403)
    }

    // Mark read for current participant
    const unreadField = user.uid === buyerUid ? 'buyerUnread' : 'sellerUnread'
    if (Number(convoDoc.data[unreadField] ?? 0) > 0) {
      await fsUpdateDoc(`conversations/${id}`, { [unreadField]: 0 }, ['updatedAt'], idToken).catch(() => {})
    }

    const [buyerProf, sellerProf, suppliers, product, msgDocs] = await Promise.all([
      fsGetDoc(`userProfiles/${buyerUid}`, idToken).catch(() => null),
      fsGetDoc(`userProfiles/${sellerUid}`, idToken).catch(() => null),
      listSuppliers(),
      convoDoc.data.productId ? getProductById(convoDoc.data.productId, idToken).catch(() => null) : Promise.resolve(null),
      fsRunQuery({
        parentPath: `conversations/${id}`,
        collectionId: 'messages',
        where: [{ field: user.uid === buyerUid ? 'buyerUid' : 'sellerUid', op: 'EQUAL', value: user.uid }],
        limit: 200,
        idToken,
      }),
    ])

    const sup = convoDoc.data.supplierId
      ? suppliers.find((s) => String(s.id) === String(convoDoc.data.supplierId))
      : undefined

    const buyerName = String(buyerProf?.data?.fullName || 'Buyer')
    const sellerName = String(sellerProf?.data?.fullName || 'Supplier')

    const messages = msgDocs
      .map((m) => ({
        id: normalizeId(m._id),
        conversation_id: normalizeId(id),
        sender_id: String(m.data.senderUid || ''),
        sender_name: m.data.senderUid === buyerUid ? buyerName : sellerName,
        body: String(m.data.body || ''),
        created_at: String(m.data.createdAt || new Date().toISOString()),
      }))
      .sort((a, b) => a.created_at.localeCompare(b.created_at))

    return c.json({
      conversation: {
        id: normalizeId(convoDoc.data.id ?? id),
        buyer_id: buyerUid,
        seller_user_id: sellerUid,
        supplier_id: convoDoc.data.supplierId ? normalizeId(convoDoc.data.supplierId) : null,
        product_id: convoDoc.data.productId ? normalizeId(convoDoc.data.productId) : null,
        subject: String(convoDoc.data.subject || 'Trade Inquiry'),
        last_message: String(convoDoc.data.lastMessage || ''),
        last_message_at: String(convoDoc.data.updatedAt || convoDoc.data.createdAt || new Date().toISOString()),
        buyer_name: buyerName,
        buyer_company: String(buyerProf?.data?.companyName || ''),
        seller_name: sellerName,
        seller_company: sup?.company_name || String(sellerProf?.data?.companyName || 'Global Supplier'),
        seller_slug: sup?.slug || '',
        product_title: product?.title || null,
        product_slug: product?.slug || null,
      },
      messages,
    })
  } catch (err: any) {
    if (err instanceof FirestoreApiError && err.status === 403) {
      return c.json({ error: 'Access denied' }, 403)
    }
    return c.json({ error: err?.message || 'Failed to load conversation' }, 500)
  }
})

// POST /api/messages/:id/reply
api.post('/:id/reply', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const id = sanitizeDocId(c.req.param('id'))
  const body = await c.req.json().catch(() => null)
  if (!id || !body || !body.message) return c.json({ error: 'message required' }, 400)

  try {
    const convoDoc = await fsGetDoc(`conversations/${id}`, idToken)
    if (!convoDoc) return c.json({ error: 'Conversation not found' }, 404)

    const buyerUid = String(convoDoc.data.buyerUid || '')
    const sellerUid = String(convoDoc.data.sellerUid || '')
    if (buyerUid !== user.uid && sellerUid !== user.uid) {
      return c.json({ error: 'Access denied' }, 403)
    }

    const messageBody = clamp(body.message, 4000)
    const msgId = generateNumericId()

    await fsCreateDoc(
      `conversations/${id}/messages/${msgId}`,
      {
        conversationId: id,
        buyerUid,
        sellerUid,
        senderUid: user.uid,
        body: messageBody,
      },
      ['createdAt'],
      idToken
    )

    const otherUnreadField = user.uid === buyerUid ? 'sellerUnread' : 'buyerUnread'
    await fsUpdateDoc(
      `conversations/${id}`,
      {
        lastMessage: clamp(messageBody, 200),
        [otherUnreadField]: Number(convoDoc.data[otherUnreadField] ?? 0) + 1,
      },
      ['updatedAt'],
      idToken
    )

    return c.json({ success: true })
  } catch (err: any) {
    if (err instanceof FirestoreApiError) {
      return c.json({ error: err.message }, err.status === 403 ? 403 : 400)
    }
    return c.json({ error: err?.message || 'Failed to send reply' }, 500)
  }
})

export default api
