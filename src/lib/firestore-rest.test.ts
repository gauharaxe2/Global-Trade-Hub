import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { fromFsDoc, fromFsValue, generateNumericId, sanitizeDocId, toFsValue } from './firestore-rest'
import { filterAndSortProducts } from './firestore-data'
import { SEED_CATEGORIES, SEED_PRODUCTS, SEED_SUPPLIERS } from './catalog-seed'
import app from '../index'

describe('Firestore REST value encoding/decoding', () => {
  it('round-trips primitives, arrays, maps, and dates', () => {
    const now = new Date('2026-01-15T12:00:00.000Z')
    assert.equal(fromFsValue(toFsValue(null)), null)
    assert.equal(fromFsValue(toFsValue(true)), true)
    assert.equal(fromFsValue(toFsValue(42)), 42)
    assert.equal(fromFsValue(toFsValue(19.95)), 19.95)
    assert.equal(fromFsValue(toFsValue('hello')), 'hello')
    assert.equal(fromFsValue(toFsValue(now)), '2026-01-15T12:00:00.000Z')
    assert.deepEqual(fromFsValue(toFsValue([1, 'two', false])), [1, 'two', false])
    assert.deepEqual(fromFsValue(toFsValue({ a: 1, b: 'x', skip: undefined })), { a: 1, b: 'x' })
  })

  it('decodes Firestore document name into _id and data.id', () => {
    const decoded = fromFsDoc({
      name: 'projects/possible-hydra-vj4jh/databases/test/documents/categories/12',
      fields: { name: { stringValue: 'Electronics' }, sortOrder: { integerValue: '1' } },
    })
    assert.equal(decoded._id, '12')
    assert.equal(decoded.data.id, '12')
    assert.equal(decoded.data.name, 'Electronics')
    assert.equal(decoded.data.sortOrder, 1)
  })

  it('generates safe numeric string IDs compatible with parseInt and Firestore rules', () => {
    const id = generateNumericId()
    assert.match(id, /^[0-9]+$/)
    assert.ok(Number.isSafeInteger(Number(id)))
    assert.equal(String(parseInt(id, 10)), id)
  })

  it('sanitizes document IDs to safe characters', () => {
    assert.equal(sanitizeDocId('abc-123_XYZ/../!'), 'abc-123_XYZ')
  })
})

describe('filterAndSortProducts pure logic', () => {
  it('filters by query, category (including subcategories), price, and dropship', () => {
    const all = filterAndSortProducts(SEED_PRODUCTS, SEED_SUPPLIERS, SEED_CATEGORIES, { limit: 60 })
    assert.equal(all.total, SEED_PRODUCTS.length)

    const earbuds = filterAndSortProducts(SEED_PRODUCTS, SEED_SUPPLIERS, SEED_CATEGORIES, { q: 'earbuds' })
    assert.ok(earbuds.total >= 1)
    assert.ok(earbuds.products.every((p) => (p.title + p.description).toLowerCase().includes('earbuds')))

    const sortedAsc = filterAndSortProducts(SEED_PRODUCTS, SEED_SUPPLIERS, SEED_CATEGORIES, {
      sort: 'price_asc',
      limit: 10,
    })
    for (let i = 1; i < sortedAsc.products.length; i++) {
      assert.ok(sortedAsc.products[i].price_min >= sortedAsc.products[i - 1].price_min)
    }
  })
})

describe('Hono app routes (Firebase Firestore backend)', () => {
  it('serves SSR pages cleanly without Cloudflare D1', async () => {
    const paths = ['/', '/products', '/products/tws-wireless-bluetooth-earbuds-anc', '/suppliers', '/rfq', '/login']
    for (const p of paths) {
      const res = await app.fetch(new Request(`http://localhost:3000${p}`), {})
      assert.equal(res.status, 200, `Expected 200 for ${p}, got ${res.status}`)
      const html = await res.text()
      assert.ok(html.includes("Axe's Era Trade HUB"), `Expected brand name on ${p}`)
    }
  })

  it('serves public catalog APIs', async () => {
    const catRes = await app.fetch(new Request('http://localhost:3000/api/categories'), {})
    assert.equal(catRes.status, 200)
    const catJson = (await catRes.json()) as any
    assert.ok(Array.isArray(catJson.categories) && catJson.categories.length > 0)

    const prodRes = await app.fetch(new Request('http://localhost:3000/api/products?limit=5'), {})
    assert.equal(prodRes.status, 200)
    const prodJson = (await prodRes.json()) as any
    assert.equal(prodJson.products.length, 5)
    assert.ok(prodJson.total >= 30)

    const supRes = await app.fetch(new Request('http://localhost:3000/api/suppliers'), {})
    assert.equal(supRes.status, 200)
    const supJson = (await supRes.json()) as any
    assert.ok(Array.isArray(supJson.suppliers) && supJson.suppliers.length > 0)

    const rfqRes = await app.fetch(new Request('http://localhost:3000/api/rfq'), {})
    assert.equal(rfqRes.status, 200)
    const rfqJson = (await rfqRes.json()) as any
    assert.ok(Array.isArray(rfqJson.rfqs) && rfqJson.rfqs.length > 0)
  })

  it('blocks @demo.com sign-in with 403 and protects private routes', async () => {
    const demoRes = await app.fetch(
      new Request('http://localhost:3000/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'buyer@demo.com', password: 'password123' }),
      }),
      {}
    )
    assert.equal(demoRes.status, 403)

    const cartGet = await app.fetch(new Request('http://localhost:3000/api/cart'), {})
    assert.equal(cartGet.status, 200)
    const cartJson = (await cartGet.json()) as any
    assert.deepEqual(cartJson.items, [])

    const cartPost = await app.fetch(
      new Request('http://localhost:3000/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: 1, quantity: 1 }),
      }),
      {}
    )
    assert.equal(cartPost.status, 401)

    const protectedPaths = ['/api/orders', '/api/stores', '/api/listings', '/api/sourcing', '/api/messages/conversations']
    for (const p of protectedPaths) {
      const res = await app.fetch(new Request(`http://localhost:3000${p}`), {})
      assert.equal(res.status, 401, `Expected 401 for ${p}, got ${res.status}`)
    }

    const sellerRes = await app.fetch(new Request('http://localhost:3000/api/dashboard/stats'), {})
    assert.equal(sellerRes.status, 403)
  })
})
