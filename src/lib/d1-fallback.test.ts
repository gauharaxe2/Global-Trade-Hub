import test from 'node:test'
import assert from 'node:assert/strict'
import { createD1FallbackDatabase } from './d1-fallback'
import { ensureDbInitialized } from './db-init'
import { GET, POST } from '../../api/index'

test('D1 fallback executes CRUD, sanitization, meta fields, and batch rollback', async () => {
  const db = await createD1FallbackDatabase()

  await db.prepare(
    'CREATE TABLE items (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, active INTEGER, note TEXT)'
  ).run()

  const insertRes = await db
    .prepare('INSERT INTO items (name, active, note) VALUES (?, ?, ?)')
    .bind('widget', true, undefined)
    .run()

  assert.equal(insertRes.success, true)
  assert.equal(insertRes.meta.changes, 1)
  assert.equal(insertRes.meta.last_row_id, 1)

  const row = await db.prepare('SELECT id, name, active, note FROM items WHERE id = ?').bind(1).first<{
    id: number
    name: string
    active: number
    note: string | null
  }>()
  assert.deepEqual(row, { id: 1, name: 'widget', active: 1, note: null })

  const scalar = await db.prepare('SELECT name FROM items WHERE id = ?').bind(1).first<string>('name')
  assert.equal(scalar, 'widget')

  await assert.rejects(async () => {
    await db.batch([
      db.prepare('INSERT INTO items (name, active, note) VALUES (?, ?, ?)').bind('second', false, 'ok'),
      db.prepare('INSERT INTO items (name, active, note) VALUES (?, ?, ?)').bind('widget', false, 'dup'),
    ])
  })

  const allRes = await db.prepare('SELECT id, name FROM items ORDER BY id ASC').all<{ id: number; name: string }>()
  assert.equal(allRes.results.length, 1)
  assert.equal(allRes.results[0].name, 'widget')
})

test('ensureDbInitialized populates categories, suppliers, and products on fallback DB', async () => {
  const db = await createD1FallbackDatabase()
  await ensureDbInitialized(db)
  // Calling twice should be idempotent
  await ensureDbInitialized(db)

  const catCount = await db.prepare('SELECT COUNT(*) as cnt FROM categories').first<number>('cnt')
  const prodCount = await db.prepare('SELECT COUNT(*) as cnt FROM products').first<number>('cnt')
  const supCount = await db.prepare('SELECT COUNT(*) as cnt FROM suppliers').first<number>('cnt')

  assert.ok((catCount ?? 0) >= 12)
  assert.ok((prodCount ?? 0) >= 30)
  assert.ok((supCount ?? 0) >= 15)
})

test('Vercel entrypoint serves SSR pages, API JSON, and auth flows end-to-end', async () => {
  const homeRes = await GET(new Request('https://example.vercel.app/'))
  assert.equal(homeRes.status, 200)
  const homeHtml = await homeRes.text()
  assert.ok(homeHtml.includes('GlobalTrade Hub'))

  const productsPageRes = await GET(new Request('https://example.vercel.app/products'))
  assert.equal(productsPageRes.status, 200)

  const loginPageRes = await GET(new Request('https://example.vercel.app/login'))
  assert.equal(loginPageRes.status, 200)
  const loginHtml = await loginPageRes.text()
  assert.equal(loginHtml.includes('@demo.com'), false)

  const apiCatsRes = await GET(new Request('https://example.vercel.app/api/categories'))
  assert.equal(apiCatsRes.status, 200)
  const catsJson = (await apiCatsRes.json()) as { categories: unknown[] }
  assert.ok(Array.isArray(catsJson.categories) && catsJson.categories.length > 0)

  const apiProdsRes = await GET(new Request('https://example.vercel.app/api/products'))
  assert.equal(apiProdsRes.status, 200)
  const prodsJson = (await apiProdsRes.json()) as { products: unknown[]; total: number }
  assert.ok(prodsJson.total > 0 && prodsJson.products.length > 0)

  const demoLoginRes = await POST(
    new Request('https://example.vercel.app/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'buyer@demo.com', password: 'password123' }),
    })
  )
  assert.equal(demoLoginRes.status, 403)

  const registerEmail = `vercel-test-${Date.now()}@example.com`
  const regRes = await POST(
    new Request('https://example.vercel.app/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: registerEmail,
        password: 'password123',
        full_name: 'Vercel Tester',
        role: 'buyer',
        company_name: 'Vercel Test Corp',
      }),
    })
  )
  assert.equal(regRes.status, 200)
  const setCookie = regRes.headers.get('set-cookie') || ''
  assert.ok(setCookie.includes('session_token='))
  const tokenCookie = setCookie.split(';')[0]

  const meRes = await GET(
    new Request('https://example.vercel.app/api/auth/me', {
      headers: { Cookie: tokenCookie },
    })
  )
  assert.equal(meRes.status, 200)
  const meJson = (await meRes.json()) as { user: { email: string; full_name: string } | null }
  assert.equal(meJson.user?.email, registerEmail)
  assert.equal(meJson.user?.full_name, 'Vercel Tester')
})
