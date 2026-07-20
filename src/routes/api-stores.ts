import { Hono } from 'hono'
import { testStoreConnection, pushProductToStore, PLATFORM_META, ALL_PLATFORMS } from '../lib/connectors'

type Bindings = { DB: D1Database }
const api = new Hono<{ Bindings: Bindings }>()

// GET /api/stores/platforms - metadata about supported platforms
api.get('/platforms', async (c) => {
  return c.json({
    platforms: ALL_PLATFORMS.map((p) => ({ key: p, ...PLATFORM_META[p] }))
  })
})

// GET /api/stores - list current user's store connections
api.get('/', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)
  const { results } = await c.env.DB.prepare(
    `SELECT id, platform, store_name, store_url, status, last_synced_at, last_sync_result, products_synced_count, created_at
     FROM store_connections WHERE user_id = ? ORDER BY created_at DESC`
  )
    .bind(user.id)
    .all()
  return c.json({ stores: results })
})

// POST /api/stores - create a new store connection (tests it first)
// body: { platform, store_name, store_url, api_key?, api_secret?, access_token? }
api.post('/', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)

  const body = await c.req.json().catch(() => null)
  if (!body || !body.platform || !body.store_name) {
    return c.json({ error: 'platform and store_name required' }, 400)
  }
  if (!ALL_PLATFORMS.includes(body.platform)) return c.json({ error: 'Unsupported platform' }, 400)

  const testResult = await testStoreConnection(body.platform, {
    store_url: body.store_url,
    api_key: body.api_key,
    api_secret: body.api_secret,
    access_token: body.access_token
  })

  const result = await c.env.DB.prepare(
    `INSERT INTO store_connections (user_id, platform, store_name, store_url, api_key, api_secret, access_token, status, last_sync_result, last_synced_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      user.id, body.platform, body.store_name, body.store_url || null,
      body.api_key || null, body.api_secret || null, body.access_token || null,
      testResult.success ? 'connected' : 'error',
      testResult.message,
      testResult.success ? new Date().toISOString() : null
    )
    .run()

  return c.json({
    success: true,
    id: result.meta.last_row_id,
    connection_test: testResult
  })
})

// POST /api/stores/:id/test - re-test an existing connection
api.post('/:id/test', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)
  const id = parseInt(c.req.param('id'))

  const store = await c.env.DB.prepare('SELECT * FROM store_connections WHERE id = ? AND user_id = ?').bind(id, user.id).first()
  if (!store) return c.json({ error: 'Store connection not found' }, 404)

  const testResult = await testStoreConnection(store.platform as string, {
    store_url: store.store_url as string,
    api_key: store.api_key as string,
    api_secret: store.api_secret as string,
    access_token: store.access_token as string
  })

  await c.env.DB.prepare(
    `UPDATE store_connections SET status = ?, last_sync_result = ?, last_synced_at = CURRENT_TIMESTAMP WHERE id = ?`
  )
    .bind(testResult.success ? 'connected' : 'error', testResult.message, id)
    .run()

  return c.json({ connection_test: testResult })
})

// DELETE /api/stores/:id
api.delete('/:id', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)
  const id = parseInt(c.req.param('id'))
  await c.env.DB.prepare('DELETE FROM store_connections WHERE id = ? AND user_id = ?').bind(id, user.id).run()
  await c.env.DB.prepare('DELETE FROM product_listings WHERE store_connection_id = ?').bind(id).run()
  return c.json({ success: true })
})

// POST /api/stores/:id/sync - push all of the user's "pending" listings for this store (on-demand, no background jobs)
api.post('/:id/sync', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Login required' }, 401)
  const id = parseInt(c.req.param('id'))

  const store = await c.env.DB.prepare('SELECT * FROM store_connections WHERE id = ? AND user_id = ?').bind(id, user.id).first()
  if (!store) return c.json({ error: 'Store connection not found' }, 404)

  const { results: listings } = await c.env.DB.prepare(
    `SELECT pl.*, p.title, p.description, p.main_image, p.price_min, p.currency, p.model_number
     FROM product_listings pl JOIN products p ON p.id = pl.product_id
     WHERE pl.store_connection_id = ? AND pl.sync_status IN ('pending', 'error')`
  )
    .bind(id)
    .all()

  let synced = 0
  let failed = 0
  for (const listing of listings as any[]) {
    const result = await pushProductToStore(
      store.platform as string,
      { store_url: store.store_url as string, api_key: store.api_key as string, api_secret: store.api_secret as string, access_token: store.access_token as string },
      { title: listing.title, description: listing.description, price: listing.listed_price || listing.price_min, currency: listing.currency, main_image: listing.main_image, sku: listing.model_number }
    )
    if (result.success) {
      synced++
      await c.env.DB.prepare(
        `UPDATE product_listings SET sync_status = 'synced', external_id = ?, external_url = ?, error_message = NULL, last_synced_at = CURRENT_TIMESTAMP WHERE id = ?`
      )
        .bind(result.external_id || null, result.external_url || null, listing.id)
        .run()
    } else {
      failed++
      await c.env.DB.prepare(
        `UPDATE product_listings SET sync_status = 'error', error_message = ?, last_synced_at = CURRENT_TIMESTAMP WHERE id = ?`
      )
        .bind(result.message, listing.id)
        .run()
    }
  }

  const summary = `Synced ${synced} product(s)${failed ? `, ${failed} failed` : ''}.`
  await c.env.DB.prepare(
    `UPDATE store_connections SET last_synced_at = CURRENT_TIMESTAMP, last_sync_result = ?, products_synced_count = products_synced_count + ? WHERE id = ?`
  )
    .bind(summary, synced, id)
    .run()

  return c.json({ success: true, synced, failed, total: listings.length, summary })
})

export default api
