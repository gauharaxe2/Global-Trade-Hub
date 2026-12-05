import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateListingPricing,
  formatDescriptionAsHtml,
  optimizeListingCopy,
  scoreProductListing,
  truncateForPlatform,
} from './listing-optimizer'
import {
  ALL_PLATFORMS,
  PLATFORM_META,
  SUPPORTED_LIVE_PLATFORMS,
  isPrivateOrBlockedHost,
  testStoreConnection,
  validateHttpsUrl,
} from './connectors'

test('calculateListingPricing computes percent markup and eBay/Shopify fees accurately', () => {
  const ebay = calculateListingPricing({
    cost: 20,
    shippingCost: 5,
    markupType: 'percent',
    markupValue: 100,
    platform: 'ebay',
  })
  assert.equal(ebay.totalCost, 25)
  assert.equal(ebay.listedPrice, 50)
  // eBay fee: 13.25% of 50 = 6.625 + 0.30 = 6.925 -> 6.93
  assert.equal(ebay.platformFee, 6.93)
  assert.equal(ebay.netProfit, 18.07)
  assert.ok(ebay.marginPct > 35 && ebay.marginPct < 37)

  const shopify = calculateListingPricing({
    cost: 10,
    markupType: 'multiplier',
    markupValue: 2.5,
    platform: 'shopify',
    roundTo99: true,
  })
  assert.equal(shopify.listedPrice, 25.99)
  assert.ok(shopify.platformFee > 1 && shopify.platformFee < 1.2)
  assert.ok(shopify.netProfit > 14)

  const fixed = calculateListingPricing({
    cost: 15,
    markupType: 'fixed',
    markupValue: 10,
    platform: 'cjdropshipping',
  })
  assert.equal(fixed.listedPrice, 25)
  assert.equal(fixed.platformFee, 0)
  assert.equal(fixed.netProfit, 10)
})

test('scoreProductListing rewards complete optimized listings and flags weak ones', () => {
  const weak = scoreProductListing({ title: 'Hat', priceMin: 0 })
  assert.ok(weak.score < 30)
  assert.equal(weak.grade, 'Needs Work')

  const strong = scoreProductListing({
    title: 'Wireless ANC Bluetooth 5.3 Foldable Headphones 40H Battery',
    description:
      'Commercial-grade active noise cancelling headphones with 40mm titanium drivers, USB-C fast charging, carrying case, and 12-month warranty for retail and wholesale buyers.',
    mainImage: 'https://cdn.example.com/headphones.jpg',
    priceMin: 18.5,
    priceMax: 24.0,
    categoryId: 1,
    modelNumber: 'AXE-WH530',
    originCountry: 'China',
    tags: 'headphones, bluetooth, anc, wireless, wholesale',
    priceTiersCount: 3,
    dropshipAvailable: true,
  })
  assert.equal(strong.score, 100)
  assert.equal(strong.grade, 'Excellent')
  assert.equal(strong.platformTitleStatus.ebay.ok, true)
})

test('optimizeListingCopy enforces eBay 80-char limit and extracts relevant tags', () => {
  const longTitle =
    'industrial stainless steel automatic espresso coffee machine commercial cafe dual boiler 220v pid temperature control oem factory'
  const res = optimizeListingCopy({
    title: longTitle,
    categoryName: 'Kitchen Appliances',
    originCountry: 'Italy',
    minOrderQty: 5,
    unit: 'unit',
    role: 'manufacturer',
    platform: 'ebay',
  })
  assert.ok(res.title.length <= 80, `Expected <= 80 chars, got ${res.title.length}`)
  assert.ok(res.warnings.length >= 1)
  assert.ok(res.description.includes('OEM / ODM'))
  assert.ok(res.tags.includes('factory direct'))
})

test('truncateForPlatform trims on word boundaries and formatDescriptionAsHtml converts bullets safely', () => {
  const t = truncateForPlatform('Alpha Beta Gamma Delta Epsilon Zeta', 20)
  assert.ok(t.length <= 20)
  assert.equal(t, 'Alpha Beta Gamma')

  const html = formatDescriptionAsHtml('Intro <script>x</script>\n• Spec A\n• Spec B')
  assert.ok(!html.includes('<script>'))
  assert.ok(html.includes('&lt;script&gt;'))
  assert.ok(html.includes('<ul>'))
  assert.ok(html.includes('<li>Spec A</li>'))
})

test('connectors expose Shopify, eBay, CJdropshipping, and WooCommerce as live bidirectional platforms', () => {
  for (const key of ['shopify', 'ebay', 'cjdropshipping', 'woocommerce']) {
    assert.ok(SUPPORTED_LIVE_PLATFORMS.includes(key), `${key} must be live`)
    assert.ok(ALL_PLATFORMS.includes(key), `${key} must be in ALL_PLATFORMS`)
    assert.equal(PLATFORM_META[key].live, true)
    assert.equal(PLATFORM_META[key].bidirectional, true)
    assert.equal(PLATFORM_META[key].supportsPush, true)
    assert.equal(PLATFORM_META[key].supportsImport, true)
  }
})

test('SSRF validator blocks private, loopback, metadata, non-HTTPS, and raw IP hosts', () => {
  assert.equal(isPrivateOrBlockedHost('localhost'), true)
  assert.equal(isPrivateOrBlockedHost('127.0.0.1'), true)
  assert.equal(isPrivateOrBlockedHost('169.254.169.254'), true)
  assert.equal(isPrivateOrBlockedHost('10.0.0.5'), true)
  assert.equal(isPrivateOrBlockedHost('192.168.1.1'), true)
  assert.equal(isPrivateOrBlockedHost('metadata.google.internal'), true)
  assert.equal(isPrivateOrBlockedHost('[::1]'), true)
  assert.equal(isPrivateOrBlockedHost('my-store.myshopify.com'), false)

  assert.equal(validateHttpsUrl('http://example.com').ok, false)
  assert.equal(validateHttpsUrl('https://127.0.0.1/admin').ok, false)
  assert.equal(validateHttpsUrl('https://user:pass@example.com').ok, false)
  assert.equal(validateHttpsUrl('https://my-store.myshopify.com').ok, true)
})

test('testStoreConnection returns clear validation errors without making blind calls when creds missing', async () => {
  const shp = await testStoreConnection('shopify', {})
  assert.equal(shp.success, false)
  assert.match(shp.message, /domain/i)

  const ebay = await testStoreConnection('ebay', {})
  assert.equal(ebay.success, false)
  assert.match(ebay.message, /token/i)

  const cj = await testStoreConnection('cjdropshipping', {})
  assert.equal(cj.success, false)
  assert.match(cj.message, /CJ-Access-Token/i)
})
