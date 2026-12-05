// E-commerce & sourcing platform connectors — on-demand bidirectional REST calls.
// Real bidirectional implementations:
//   - Shopify (Admin REST API 2024-01)
//   - eBay (Sell Inventory REST API — Production & Sandbox)
//   - CJdropshipping (Open API v2.0 — direct CJ-Access-Token or email + API Key exchange)
//   - WooCommerce (WP REST API v3)
// Amazon / Etsy / BigCommerce: coming soon — connections saved for record-keeping.

import { formatDescriptionAsHtml, truncateForPlatform } from './listing-optimizer'

export interface StoreCreds {
  store_url?: string | null
  api_key?: string | null
  api_secret?: string | null
  access_token?: string | null
  sandbox?: boolean
}

export interface ProductPushInput {
  title: string
  description?: string
  price: number
  compare_at_price?: number
  currency?: string
  main_image?: string
  images?: string[]
  sku?: string
  tags?: string[] | string
  quantity?: number
  vendor?: string
  category_name?: string
  external_id?: string
  source_url?: string
  min_order_qty?: number
  origin_country?: string
}

export interface RemoteProduct {
  external_id: string
  title: string
  description: string
  price: number
  compare_at_price?: number
  currency: string
  main_image: string
  images: string[]
  sku: string
  quantity: number
  category_name: string
  tags: string[]
  external_url: string
  origin_country?: string
  vendor?: string
  platform: string
}

export interface ConnectorResult {
  success: boolean
  message: string
  external_id?: string
  external_url?: string
  resolved_access_token?: string
  raw?: any
}

export interface FetchProductsResult {
  success: boolean
  message: string
  products: RemoteProduct[]
  resolved_access_token?: string
  total?: number
}

export const SUPPORTED_LIVE_PLATFORMS = ['shopify', 'ebay', 'cjdropshipping', 'woocommerce']
export const ALL_PLATFORMS = [
  'shopify',
  'ebay',
  'cjdropshipping',
  'woocommerce',
  'amazon',
  'etsy',
  'bigcommerce',
]

export interface PlatformMeta {
  name: string
  icon: string
  live: boolean
  bidirectional: boolean
  featured: boolean
  badgeColor: string
  helpText: string
  urlPlaceholder: string
  urlLabel: string
  authSummary: string
  supportsPush: boolean
  supportsImport: boolean
}

export const PLATFORM_META: Record<string, PlatformMeta> = {
  shopify: {
    name: 'Shopify',
    icon: 'fa-brands fa-shopify',
    live: true,
    bidirectional: true,
    featured: true,
    badgeColor: 'emerald',
    urlLabel: 'Store Domain',
    urlPlaceholder: 'my-store.myshopify.com',
    authSummary: 'Admin API Access Token (read_products, write_products)',
    helpText:
      'Enter your Shopify domain (e.g. my-store.myshopify.com) and a Custom App Admin API access token with read_products and write_products scopes.',
    supportsPush: true,
    supportsImport: true,
  },
  ebay: {
    name: 'eBay',
    icon: 'fa-brands fa-ebay',
    live: true,
    bidirectional: true,
    featured: true,
    badgeColor: 'blue',
    urlLabel: 'Environment / Store URL',
    urlPlaceholder: 'https://www.ebay.com (or include "sandbox" for eBay Sandbox)',
    authSummary: 'OAuth User Access Token (sell.inventory scope)',
    helpText:
      'Paste your eBay OAuth User Access Token with sell.inventory scope from the eBay Developer Portal. Include "sandbox" in the URL to use api.sandbox.ebay.com.',
    supportsPush: true,
    supportsImport: true,
  },
  cjdropshipping: {
    name: 'CJdropshipping',
    icon: 'fa-solid fa-boxes-packing',
    live: true,
    bidirectional: true,
    featured: true,
    badgeColor: 'orange',
    urlLabel: 'API Endpoint (optional)',
    urlPlaceholder: 'https://developers.cjdropshipping.com',
    authSummary: 'CJ-Access-Token OR Account Email + API Key',
    helpText:
      'Paste your CJ-Access-Token directly, or enter your CJdropshipping email (API Key field) and Open API Key (API Secret field) to automatically exchange for a live session token.',
    supportsPush: true,
    supportsImport: true,
  },
  woocommerce: {
    name: 'WooCommerce',
    icon: 'fa-brands fa-wordpress',
    live: true,
    bidirectional: true,
    featured: false,
    badgeColor: 'purple',
    urlLabel: 'Store HTTPS URL',
    urlPlaceholder: 'https://yourstore.com',
    authSummary: 'Consumer Key & Consumer Secret (Read/Write)',
    helpText:
      'Enter your HTTPS store URL plus Consumer Key / Consumer Secret from WooCommerce > Settings > Advanced > REST API.',
    supportsPush: true,
    supportsImport: true,
  },
  amazon: {
    name: 'Amazon Seller Central',
    icon: 'fa-brands fa-amazon',
    live: false,
    bidirectional: false,
    featured: false,
    badgeColor: 'slate',
    urlLabel: 'Seller Store URL',
    urlPlaceholder: 'https://sellercentral.amazon.com',
    authSummary: 'SP-API OAuth (coming soon)',
    helpText:
      'Amazon SP-API requires OAuth + AWS SigV4 signing — coming soon. Your connection can be saved for record-keeping.',
    supportsPush: false,
    supportsImport: false,
  },
  etsy: {
    name: 'Etsy',
    icon: 'fa-brands fa-etsy',
    live: false,
    bidirectional: false,
    featured: false,
    badgeColor: 'slate',
    urlLabel: 'Shop URL',
    urlPlaceholder: 'https://www.etsy.com/shop/yourshop',
    authSummary: 'OAuth 2.0 (coming soon)',
    helpText: 'Etsy Open API v3 integration coming soon. Your connection can be saved for record-keeping.',
    supportsPush: false,
    supportsImport: false,
  },
  bigcommerce: {
    name: 'BigCommerce',
    icon: 'fa-solid fa-cart-shopping',
    live: false,
    bidirectional: false,
    featured: false,
    badgeColor: 'slate',
    urlLabel: 'Store URL',
    urlPlaceholder: 'https://store.example.com',
    authSummary: 'Store API Token (coming soon)',
    helpText: 'BigCommerce API integration coming soon. Your connection can be saved for record-keeping.',
    supportsPush: false,
    supportsImport: false,
  },
}

// ---------------------------------------------------------------------------
// SSRF protection — blocks private, loopback, link-local, metadata, raw IPs
// ---------------------------------------------------------------------------
export function isPrivateOrBlockedHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '')
  if (!host) return true
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === 'metadata'
  ) {
    return true
  }
  // Block raw IPv6 addresses
  if (host.includes(':')) return true
  // Block raw IPv4 addresses (including 127.*, 10.*, 172.16-31.*, 192.168.*, 169.254.*, 0.*)
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return true
  // Must have at least one dot and valid hostname characters
  if (!host.includes('.') || !/^[a-z0-9.-]+$/.test(host)) return true
  return false
}

export function validateHttpsUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; error: string } {
  const trimmed = String(rawUrl || '').trim()
  if (!trimmed) return { ok: false, error: 'Store URL is required.' }
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  let parsed: URL
  try {
    parsed = new URL(withScheme)
  } catch {
    return { ok: false, error: 'Invalid store URL format.' }
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only HTTPS store URLs are allowed for security.' }
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URL credentials are not allowed.' }
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    return { ok: false, error: 'Private, loopback, or raw IP hostnames are blocked.' }
  }
  return { ok: true, url: parsed }
}

function stripHtml(html: string): string {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function normalizeTags(tags?: string[] | string): string[] {
  if (!tags) return []
  const arr = Array.isArray(tags) ? tags : String(tags).split(',')
  return arr
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 15)
}

function sanitizeSku(raw?: string, fallbackPrefix = 'AETH'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50)
  if (cleaned) return cleaned
  return `${fallbackPrefix}-${Date.now().toString(36).toUpperCase()}`
}

// ---------------------------------------------------------------------------
// 1. SHOPIFY (Admin REST API 2024-01) — Bidirectional
// ---------------------------------------------------------------------------
function resolveShopifyDomain(rawUrl: string): { ok: true; domain: string } | { ok: false; error: string } {
  let clean = String(rawUrl || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
  if (!clean) return { ok: false, error: 'Shopify store domain is required.' }
  if (!clean.includes('.')) clean = `${clean}.myshopify.com`
  const check = validateHttpsUrl(`https://${clean}`)
  if (!check.ok) return { ok: false, error: check.error }
  return { ok: true, domain: check.url.hostname }
}

async function shopifyTestConnection(creds: StoreCreds): Promise<ConnectorResult> {
  if (!creds.store_url || !creds.access_token) {
    return { success: false, message: 'Shopify store domain and Admin API access token are required.' }
  }
  const dom = resolveShopifyDomain(creds.store_url)
  if (!dom.ok) return { success: false, message: dom.error }

  try {
    const res = await fetch(`https://${dom.domain}/admin/api/2024-01/shop.json`, {
      headers: { 'X-Shopify-Access-Token': creds.access_token },
    })
    const data = (await res.json().catch(() => null)) as any
    if (!res.ok) {
      return {
        success: false,
        message: data?.errors
          ? String(typeof data.errors === 'string' ? data.errors : JSON.stringify(data.errors))
          : `Shopify returned HTTP ${res.status}. Check your domain and Admin API token.`,
      }
    }
    return {
      success: true,
      message: `Connected to Shopify store "${data?.shop?.name || dom.domain}" successfully.`,
      raw: { name: data?.shop?.name, domain: data?.shop?.domain, currency: data?.shop?.currency },
    }
  } catch (err: any) {
    return { success: false, message: `Could not reach Shopify: ${err?.message || 'network error'}` }
  }
}

async function shopifyPushProduct(creds: StoreCreds, product: ProductPushInput): Promise<ConnectorResult> {
  if (!creds.store_url || !creds.access_token) {
    return { success: false, message: 'Shopify store domain and Admin API access token are required.' }
  }
  const dom = resolveShopifyDomain(creds.store_url)
  if (!dom.ok) return { success: false, message: dom.error }

  const imageList: { src: string }[] = []
  if (product.main_image && /^https?:\/\//i.test(product.main_image)) {
    imageList.push({ src: product.main_image })
  }
  if (Array.isArray(product.images)) {
    for (const img of product.images) {
      if (img && /^https?:\/\//i.test(img) && !imageList.some((x) => x.src === img)) {
        imageList.push({ src: img })
      }
    }
  }

  const tags = normalizeTags(product.tags)
  const variant: Record<string, unknown> = {
    price: String(Number(product.price || 0).toFixed(2)),
    sku: sanitizeSku(product.sku, 'SHP'),
    inventory_management: 'shopify',
    inventory_quantity: Math.max(1, Math.floor(Number(product.quantity || 50))),
  }
  if (product.compare_at_price && product.compare_at_price > product.price) {
    variant.compare_at_price = String(Number(product.compare_at_price).toFixed(2))
  }

  try {
    const res = await fetch(`https://${dom.domain}/admin/api/2024-01/products.json`, {
      method: 'POST',
      headers: {
        'X-Shopify-Access-Token': creds.access_token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        product: {
          title: truncateForPlatform(product.title, 255),
          body_html: formatDescriptionAsHtml(product.description || ''),
          vendor: product.vendor || "Axe's Era Trade HUB",
          product_type: product.category_name || undefined,
          tags: tags.length ? tags.join(', ') : undefined,
          images: imageList.slice(0, 8),
          variants: [variant],
        },
      }),
    })
    const data = (await res.json().catch(() => null)) as any
    if (!res.ok) {
      return {
        success: false,
        message: data?.errors ? JSON.stringify(data.errors) : `Shopify returned HTTP ${res.status}.`,
      }
    }
    const p = data.product
    return {
      success: true,
      message: `Listed on Shopify (#${p.id}).`,
      external_id: String(p.id),
      external_url: `https://${dom.domain}/admin/products/${p.id}`,
      raw: { id: p.id, handle: p.handle },
    }
  } catch (err: any) {
    return { success: false, message: `Shopify push failed: ${err?.message || 'network error'}` }
  }
}

async function shopifyFetchProducts(
  creds: StoreCreds,
  opts?: { query?: string; limit?: number }
): Promise<FetchProductsResult> {
  if (!creds.store_url || !creds.access_token) {
    return {
      success: false,
      message: 'Shopify store domain and Admin API access token are required to import products.',
      products: [],
    }
  }
  const dom = resolveShopifyDomain(creds.store_url)
  if (!dom.ok) return { success: false, message: dom.error, products: [] }

  const limit = Math.min(50, Math.max(1, Number(opts?.limit || 20)))
  const params = new URLSearchParams({ limit: String(limit) })
  if (opts?.query && opts.query.trim()) params.set('title', opts.query.trim())

  try {
    const res = await fetch(`https://${dom.domain}/admin/api/2024-01/products.json?${params.toString()}`, {
      headers: { 'X-Shopify-Access-Token': creds.access_token },
    })
    const data = (await res.json().catch(() => null)) as any
    if (!res.ok) {
      return {
        success: false,
        message: data?.errors
          ? String(typeof data.errors === 'string' ? data.errors : JSON.stringify(data.errors))
          : `Shopify returned HTTP ${res.status}. Ensure read_products scope is granted.`,
        products: [],
      }
    }
    const items: RemoteProduct[] = (data?.products || []).map((p: any) => {
      const v0 = Array.isArray(p.variants) && p.variants.length ? p.variants[0] : {}
      const imgs = Array.isArray(p.images) ? p.images.map((i: any) => String(i.src || '')).filter(Boolean) : []
      const tags = typeof p.tags === 'string' ? p.tags.split(',').map((t: string) => t.trim()).filter(Boolean) : []
      return {
        external_id: String(p.id),
        title: String(p.title || 'Untitled Shopify Product'),
        description: stripHtml(p.body_html || ''),
        price: Number(v0.price || 0) || 0,
        compare_at_price: v0.compare_at_price ? Number(v0.compare_at_price) : undefined,
        currency: 'USD',
        main_image: String(p.image?.src || imgs[0] || ''),
        images: imgs,
        sku: String(v0.sku || `SHP-${p.id}`),
        quantity: Number(v0.inventory_quantity ?? 10) || 10,
        category_name: String(p.product_type || ''),
        tags,
        vendor: String(p.vendor || ''),
        external_url: `https://${dom.domain}/admin/products/${p.id}`,
        platform: 'shopify',
      }
    })
    return {
      success: true,
      message: `Loaded ${items.length} product${items.length === 1 ? '' : 's'} from Shopify.`,
      products: items,
      total: items.length,
    }
  } catch (err: any) {
    return {
      success: false,
      message: `Failed to fetch Shopify products: ${err?.message || 'network error'}`,
      products: [],
    }
  }
}

// ---------------------------------------------------------------------------
// 2. EBAY (Sell Inventory REST API v1 — Production & Sandbox) — Bidirectional
// ---------------------------------------------------------------------------
function ebayApiBase(creds: StoreCreds): { apiBase: string; webBase: string; isSandbox: boolean } {
  const isSandbox = Boolean(creds.sandbox) || /sandbox/i.test(String(creds.store_url || ''))
  return isSandbox
    ? {
        apiBase: 'https://api.sandbox.ebay.com',
        webBase: 'https://www.sandbox.ebay.com',
        isSandbox: true,
      }
    : {
        apiBase: 'https://api.ebay.com',
        webBase: 'https://www.ebay.com',
        isSandbox: false,
      }
}

function ebayErrorMessage(data: any, status: number): string {
  const first = Array.isArray(data?.errors) ? data.errors[0] : null
  if (first?.longMessage || first?.message) {
    return `${first.message || ''}${first.longMessage && first.longMessage !== first.message ? ` — ${first.longMessage}` : ''}`.trim()
  }
  return `eBay API returned HTTP ${status}. Verify your OAuth User Access Token (sell.inventory scope).`
}

async function ebayTestConnection(creds: StoreCreds): Promise<ConnectorResult> {
  if (!creds.access_token) {
    return {
      success: false,
      message: 'eBay OAuth User Access Token is required (with sell.inventory scope).',
    }
  }
  const { apiBase, isSandbox } = ebayApiBase(creds)
  try {
    const res = await fetch(`${apiBase}/sell/inventory/v1/inventory_item?limit=1`, {
      headers: {
        Authorization: `Bearer ${creds.access_token.trim()}`,
        'Accept-Language': 'en-US',
      },
    })
    if (res.ok || res.status === 204) {
      const data = (await res.json().catch(() => null)) as any
      const count = typeof data?.total === 'number' ? data.total : (data?.inventoryItems?.length ?? 0)
      return {
        success: true,
        message: `Connected to eBay ${isSandbox ? 'Sandbox' : 'Production'} Seller Inventory (${count} item${count === 1 ? '' : 's'} found).`,
        raw: { sandbox: isSandbox, total: count },
      }
    }
    const data = (await res.json().catch(() => null)) as any
    return { success: false, message: ebayErrorMessage(data, res.status) }
  } catch (err: any) {
    return { success: false, message: `Could not reach eBay API: ${err?.message || 'network error'}` }
  }
}

async function ebayPushProduct(creds: StoreCreds, product: ProductPushInput): Promise<ConnectorResult> {
  if (!creds.access_token) {
    return {
      success: false,
      message: 'eBay OAuth User Access Token is required to list products on eBay.',
    }
  }
  const { apiBase, webBase, isSandbox } = ebayApiBase(creds)
  const sku = sanitizeSku(product.sku, 'EBAY')
  const title80 = truncateForPlatform(product.title, 80)
  const imageUrls: string[] = []
  if (product.main_image && /^https?:\/\//i.test(product.main_image)) imageUrls.push(product.main_image)
  if (Array.isArray(product.images)) {
    for (const img of product.images) {
      if (img && /^https?:\/\//i.test(img) && !imageUrls.includes(img)) imageUrls.push(img)
    }
  }

  const inventoryBody: Record<string, unknown> = {
    availability: {
      shipToLocationAvailability: {
        quantity: Math.max(1, Math.floor(Number(product.quantity || 25))),
      },
    },
    condition: 'NEW',
    product: {
      title: title80,
      description: formatDescriptionAsHtml(product.description || title80).slice(0, 4000),
      imageUrls: imageUrls.slice(0, 12),
      aspects: {
        ...(product.vendor ? { Brand: [product.vendor.slice(0, 65)] } : {}),
        ...(product.origin_country ? { 'Country/Region of Manufacture': [product.origin_country.slice(0, 65)] } : {}),
      },
    },
  }

  try {
    const putRes = await fetch(`${apiBase}/sell/inventory/v1/inventory_item/${encodeURIComponent(sku)}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${creds.access_token.trim()}`,
        'Content-Type': 'application/json',
        'Content-Language': 'en-US',
      },
      body: JSON.stringify(inventoryBody),
    })

    if (!putRes.ok && putRes.status !== 204) {
      const errData = (await putRes.json().catch(() => null)) as any
      return { success: false, message: ebayErrorMessage(errData, putRes.status) }
    }

    // Attempt to create a draft Offer so price is also attached in Seller Hub.
    // If seller hasn't set up eBay business policies yet, inventory item is still saved cleanly.
    let offerId: string | undefined
    const offerRes = await fetch(`${apiBase}/sell/inventory/v1/offer`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.access_token.trim()}`,
        'Content-Type': 'application/json',
        'Content-Language': 'en-US',
      },
      body: JSON.stringify({
        sku,
        marketplaceId: 'EBAY_US',
        format: 'FIXED_PRICE',
        availableQuantity: Math.max(1, Math.floor(Number(product.quantity || 25))),
        pricingSummary: {
          price: {
            value: String(Number(product.price || 0).toFixed(2)),
            currency: product.currency || 'USD',
          },
        },
        listingDescription: formatDescriptionAsHtml(product.description || title80).slice(0, 4000),
      }),
    }).catch(() => null)

    if (offerRes && offerRes.ok) {
      const offerData = (await offerRes.json().catch(() => null)) as any
      if (offerData?.offerId) offerId = String(offerData.offerId)
    }

    const sellerHubUrl = `${webBase}/sh/lst/drafts`
    return {
      success: true,
      message: offerId
        ? `Inventory item (${sku}) & draft offer #${offerId} created on eBay ${isSandbox ? 'Sandbox' : ''}.`.trim()
        : `Inventory item (${sku}) pushed to eBay ${isSandbox ? 'Sandbox ' : ''}Seller Inventory.`,
      external_id: offerId ? `${sku}:${offerId}` : sku,
      external_url: sellerHubUrl,
      raw: { sku, offerId, sandbox: isSandbox },
    }
  } catch (err: any) {
    return { success: false, message: `eBay push failed: ${err?.message || 'network error'}` }
  }
}

async function ebayFetchProducts(
  creds: StoreCreds,
  opts?: { query?: string; limit?: number }
): Promise<FetchProductsResult> {
  if (!creds.access_token) {
    return {
      success: false,
      message: 'eBay OAuth User Access Token is required to import products from eBay.',
      products: [],
    }
  }
  const { apiBase, webBase } = ebayApiBase(creds)
  const limit = Math.min(50, Math.max(1, Number(opts?.limit || 20)))
  const qLower = String(opts?.query || '').trim().toLowerCase()

  try {
    const res = await fetch(`${apiBase}/sell/inventory/v1/inventory_item?limit=${limit}&offset=0`, {
      headers: {
        Authorization: `Bearer ${creds.access_token.trim()}`,
        'Accept-Language': 'en-US',
      },
    })
    if (res.status === 204) {
      return { success: true, message: 'No inventory items found in this eBay account.', products: [], total: 0 }
    }
    const data = (await res.json().catch(() => null)) as any
    if (!res.ok) {
      return { success: false, message: ebayErrorMessage(data, res.status), products: [] }
    }

    const rawItems: any[] = Array.isArray(data?.inventoryItems) ? data.inventoryItems : []
    const items: RemoteProduct[] = []

    for (const item of rawItems) {
      const sku = String(item.sku || '')
      const p = item.product || {}
      const title = String(p.title || sku || 'Untitled eBay Item')
      if (qLower && !title.toLowerCase().includes(qLower) && !sku.toLowerCase().includes(qLower)) {
        continue
      }
      const imgs = Array.isArray(p.imageUrls) ? p.imageUrls.map(String).filter(Boolean) : []
      const qty = Number(item.availability?.shipToLocationAvailability?.quantity ?? 1) || 1
      let price = 0
      let currency = 'USD'
      let listingUrl = `${webBase}/sh/lst/active`

      // Try to read offer price for first 10 items to keep latency snappy
      if (items.length < 10 && sku) {
        const offerRes = await fetch(`${apiBase}/sell/inventory/v1/offer?sku=${encodeURIComponent(sku)}&limit=1`, {
          headers: { Authorization: `Bearer ${creds.access_token.trim()}` },
        }).catch(() => null)
        if (offerRes && offerRes.ok) {
          const offerData = (await offerRes.json().catch(() => null)) as any
          const offer0 = offerData?.offers?.[0]
          if (offer0?.pricingSummary?.price?.value) {
            price = Number(offer0.pricingSummary.price.value) || 0
            currency = String(offer0.pricingSummary.price.currency || 'USD')
          }
          if (offer0?.listing?.listingId) {
            listingUrl = `${webBase}/itm/${offer0.listing.listingId}`
          }
        }
      }

      const brand = Array.isArray(p.aspects?.Brand) ? String(p.aspects.Brand[0] || '') : ''
      const origin = Array.isArray(p.aspects?.['Country/Region of Manufacture'])
        ? String(p.aspects['Country/Region of Manufacture'][0] || '')
        : ''

      items.push({
        external_id: sku,
        title,
        description: stripHtml(p.description || ''),
        price,
        currency,
        main_image: imgs[0] || '',
        images: imgs,
        sku,
        quantity: qty,
        category_name: '',
        tags: brand ? [brand.toLowerCase(), 'ebay'] : ['ebay'],
        vendor: brand,
        origin_country: origin,
        external_url: listingUrl,
        platform: 'ebay',
      })
    }

    return {
      success: true,
      message: `Loaded ${items.length} inventory item${items.length === 1 ? '' : 's'} from eBay.`,
      products: items,
      total: Number(data?.total ?? items.length),
    }
  } catch (err: any) {
    return {
      success: false,
      message: `Failed to fetch eBay inventory: ${err?.message || 'network error'}`,
      products: [],
    }
  }
}

// ---------------------------------------------------------------------------
// 3. CJDROPSHIPPING (Open API v2.0) — Bidirectional
// ---------------------------------------------------------------------------
const CJ_API_BASE = 'https://developers.cjdropshipping.com/api2.0/v1'

export async function exchangeCjToken(email: string, apiKey: string): Promise<{ ok: true; token: string } | { ok: false; message: string }> {
  try {
    const res = await fetch(`${CJ_API_BASE}/authentication/getAccessToken`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), apiKey: apiKey.trim() }),
    })
    const data = (await res.json().catch(() => null)) as any
    if (!res.ok || !data?.result || !data?.data?.accessToken) {
      return {
        ok: false,
        message: data?.message || `CJdropshipping authentication failed (HTTP ${res.status}). Check your email and Open API Key.`,
      }
    }
    return { ok: true, token: String(data.data.accessToken) }
  } catch (err: any) {
    return { ok: false, message: `Could not reach CJdropshipping auth API: ${err?.message || 'network error'}` }
  }
}

async function resolveCjAccessToken(creds: StoreCreds): Promise<{ ok: true; token: string; exchanged: boolean } | { ok: false; message: string }> {
  if (creds.access_token && creds.access_token.trim()) {
    return { ok: true, token: creds.access_token.trim(), exchanged: false }
  }
  if (creds.api_key && creds.api_secret) {
    const ex = await exchangeCjToken(creds.api_key, creds.api_secret)
    if (!ex.ok) return ex
    return { ok: true, token: ex.token, exchanged: true }
  }
  return {
    ok: false,
    message: 'Provide a CJ-Access-Token, OR your CJdropshipping Email (API Key field) and Open API Key (API Secret field).',
  }
}

async function cjTestConnection(creds: StoreCreds): Promise<ConnectorResult> {
  const auth = await resolveCjAccessToken(creds)
  if (!auth.ok) return { success: false, message: auth.message }

  try {
    const res = await fetch(`${CJ_API_BASE}/product/list?pageNum=1&pageSize=1`, {
      headers: { 'CJ-Access-Token': auth.token },
    })
    const data = (await res.json().catch(() => null)) as any
    if (!res.ok || data?.result === false) {
      return {
        success: false,
        message: data?.message || `CJdropshipping returned HTTP ${res.status}. Check your CJ-Access-Token.`,
      }
    }
    const total = Number(data?.data?.total ?? 0)
    return {
      success: true,
      message: `Connected to CJdropshipping Open API v2.0${total ? ` (${total.toLocaleString()} catalog products accessible)` : ''}.`,
      resolved_access_token: auth.exchanged ? auth.token : undefined,
      raw: { total },
    }
  } catch (err: any) {
    return { success: false, message: `Could not reach CJdropshipping: ${err?.message || 'network error'}` }
  }
}

async function cjFetchProducts(
  creds: StoreCreds,
  opts?: { query?: string; limit?: number }
): Promise<FetchProductsResult> {
  const auth = await resolveCjAccessToken(creds)
  if (!auth.ok) return { success: false, message: auth.message, products: [] }

  const pageSize = Math.min(50, Math.max(1, Number(opts?.limit || 20)))
  const params = new URLSearchParams({ pageNum: '1', pageSize: String(pageSize) })
  if (opts?.query && opts.query.trim()) {
    params.set('productNameEn', opts.query.trim())
  }

  try {
    const res = await fetch(`${CJ_API_BASE}/product/list?${params.toString()}`, {
      headers: { 'CJ-Access-Token': auth.token },
    })
    const data = (await res.json().catch(() => null)) as any
    if (!res.ok || data?.result === false) {
      return {
        success: false,
        message: data?.message || `CJdropshipping returned HTTP ${res.status}.`,
        products: [],
      }
    }
    const list: any[] = Array.isArray(data?.data?.list) ? data.data.list : []
    const items: RemoteProduct[] = list.map((p: any) => {
      const pid = String(p.pid || p.productSku || '')
      const rawPrice = String(p.sellPrice || '0').split('--')[0].replace(/[^0-9.]/g, '')
      const price = Number(rawPrice) || 0
      const img = String(p.productImage || '')
      return {
        external_id: pid,
        title: String(p.productNameEn || p.productName || 'CJdropshipping Product'),
        description: String(
          p.remark ||
            `${p.productNameEn || 'Product'} sourced via CJdropshipping.${p.categoryName ? ` Category: ${p.categoryName}.` : ''}${p.productWeight ? ` Weight: ${p.productWeight}g.` : ''}`
        ).trim(),
        price,
        currency: 'USD',
        main_image: img,
        images: img ? [img] : [],
        sku: String(p.productSku || pid),
        quantity: 100,
        category_name: String(p.categoryName || ''),
        tags: [String(p.categoryName || '').toLowerCase(), 'cjdropshipping', 'dropshipping'].filter(Boolean),
        origin_country: String(p.sourceFrom || 'China'),
        vendor: 'CJdropshipping',
        external_url: pid ? `https://app.cjdropshipping.com/product-detail.html?pid=${encodeURIComponent(pid)}` : 'https://app.cjdropshipping.com',
        platform: 'cjdropshipping',
      }
    })
    return {
      success: true,
      message: `Loaded ${items.length} product${items.length === 1 ? '' : 's'} from CJdropshipping.`,
      products: items,
      resolved_access_token: auth.exchanged ? auth.token : undefined,
      total: Number(data?.data?.total ?? items.length),
    }
  } catch (err: any) {
    return {
      success: false,
      message: `Failed to fetch CJdropshipping products: ${err?.message || 'network error'}`,
      products: [],
    }
  }
}

async function cjPushProduct(creds: StoreCreds, product: ProductPushInput): Promise<ConnectorResult> {
  const auth = await resolveCjAccessToken(creds)
  if (!auth.ok) return { success: false, message: auth.message }

  try {
    // If product already references a CJ PID, add it directly to "My Products" in CJdropshipping.
    if (product.external_id && /^[A-Za-z0-9-]{8,}$/.test(product.external_id)) {
      const addRes = await fetch(`${CJ_API_BASE}/product/addToMyProduct`, {
        method: 'POST',
        headers: {
          'CJ-Access-Token': auth.token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ productId: product.external_id }),
      })
      const addData = (await addRes.json().catch(() => null)) as any
      if (addRes.ok && addData?.result) {
        return {
          success: true,
          message: `Added to CJdropshipping "My Products" (PID: ${product.external_id}).`,
          external_id: product.external_id,
          external_url: `https://app.cjdropshipping.com/product-detail.html?pid=${encodeURIComponent(product.external_id)}`,
          resolved_access_token: auth.exchanged ? auth.token : undefined,
          raw: addData?.data,
        }
      }
    }

    // Otherwise submit a product sourcing request so CJdropshipping lists & fulfills this product.
    const sku = sanitizeSku(product.sku, 'CJ')
    const payload = {
      thirdProductId: sku,
      thirdVariantId: `${sku}-V1`,
      thirdProductSku: sku,
      productName: truncateForPlatform(product.title, 200),
      productImage: product.main_image || '',
      productUrl: product.source_url || 'https://www.gauharaxe.org',
      remark: (product.description || '').slice(0, 500),
      price: String(Number(product.price || 0).toFixed(2)),
    }

    const res = await fetch(`${CJ_API_BASE}/product/sourcing/create`, {
      method: 'POST',
      headers: {
        'CJ-Access-Token': auth.token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })
    const data = (await res.json().catch(() => null)) as any
    if (!res.ok || data?.result === false) {
      return {
        success: false,
        message: data?.message || `CJdropshipping returned HTTP ${res.status}.`,
        resolved_access_token: auth.exchanged ? auth.token : undefined,
      }
    }
    const cjSourcingId = String(data?.data?.cjSourcingId || data?.data || sku)
    return {
      success: true,
      message: `Submitted to CJdropshipping Sourcing (#${cjSourcingId}).`,
      external_id: cjSourcingId,
      external_url: 'https://app.cjdropshipping.com/myCJ.html#/sourcing',
      resolved_access_token: auth.exchanged ? auth.token : undefined,
      raw: data?.data,
    }
  } catch (err: any) {
    return { success: false, message: `CJdropshipping push failed: ${err?.message || 'network error'}` }
  }
}

// ---------------------------------------------------------------------------
// 4. WOOCOMMERCE (WP REST API v3) — Bidirectional
// ---------------------------------------------------------------------------
async function woocommerceTestConnection(creds: StoreCreds): Promise<ConnectorResult> {
  if (!creds.store_url || !creds.api_key || !creds.api_secret) {
    return { success: false, message: 'Store HTTPS URL, Consumer Key, and Consumer Secret are required.' }
  }
  const check = validateHttpsUrl(creds.store_url)
  if (!check.ok) return { success: false, message: check.error }
  const base = check.url.origin + check.url.pathname.replace(/\/$/, '')
  const auth = btoa(`${creds.api_key}:${creds.api_secret}`)

  try {
    const res = await fetch(`${base}/wp-json/wc/v3/system_status`, {
      headers: { Authorization: `Basic ${auth}` },
    })
    const data = (await res.json().catch(() => null)) as any
    if (!res.ok) {
      return {
        success: false,
        message: data?.message || `WooCommerce returned HTTP ${res.status}. Check your store URL and API keys.`,
      }
    }
    return {
      success: true,
      message: `Connected to ${base} successfully.`,
      raw: { environment: data?.environment?.home_url },
    }
  } catch (err: any) {
    return { success: false, message: `Could not reach WooCommerce store: ${err?.message || 'network error'}` }
  }
}

async function woocommercePushProduct(creds: StoreCreds, product: ProductPushInput): Promise<ConnectorResult> {
  if (!creds.store_url || !creds.api_key || !creds.api_secret) {
    return { success: false, message: 'Store HTTPS URL, Consumer Key, and Consumer Secret are required.' }
  }
  const check = validateHttpsUrl(creds.store_url)
  if (!check.ok) return { success: false, message: check.error }
  const base = check.url.origin + check.url.pathname.replace(/\/$/, '')
  const auth = btoa(`${creds.api_key}:${creds.api_secret}`)

  const tags = normalizeTags(product.tags).map((name) => ({ name }))
  try {
    const res = await fetch(`${base}/wp-json/wc/v3/products`, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: truncateForPlatform(product.title, 200),
        type: 'simple',
        regular_price: String(
          Number(
            product.compare_at_price && product.compare_at_price > product.price
              ? product.compare_at_price
              : product.price
          ).toFixed(2)
        ),
        sale_price:
          product.compare_at_price && product.compare_at_price > product.price
            ? String(Number(product.price).toFixed(2))
            : undefined,
        description: formatDescriptionAsHtml(product.description || ''),
        sku: sanitizeSku(product.sku, 'WOO'),
        manage_stock: true,
        stock_quantity: Math.max(1, Math.floor(Number(product.quantity || 50))),
        tags: tags.length ? tags : undefined,
        images: product.main_image && /^https?:\/\//i.test(product.main_image) ? [{ src: product.main_image }] : [],
      }),
    })
    const data = (await res.json().catch(() => null)) as any
    if (!res.ok) {
      return { success: false, message: data?.message || `WooCommerce returned HTTP ${res.status}.` }
    }
    return {
      success: true,
      message: `Listed on WooCommerce (#${data.id}).`,
      external_id: String(data.id),
      external_url: data.permalink,
      raw: { id: data.id },
    }
  } catch (err: any) {
    return { success: false, message: `WooCommerce push failed: ${err?.message || 'network error'}` }
  }
}

async function woocommerceFetchProducts(
  creds: StoreCreds,
  opts?: { query?: string; limit?: number }
): Promise<FetchProductsResult> {
  if (!creds.store_url || !creds.api_key || !creds.api_secret) {
    return {
      success: false,
      message: 'Store HTTPS URL, Consumer Key, and Consumer Secret are required.',
      products: [],
    }
  }
  const check = validateHttpsUrl(creds.store_url)
  if (!check.ok) return { success: false, message: check.error, products: [] }
  const base = check.url.origin + check.url.pathname.replace(/\/$/, '')
  const auth = btoa(`${creds.api_key}:${creds.api_secret}`)

  const perPage = Math.min(50, Math.max(1, Number(opts?.limit || 20)))
  const params = new URLSearchParams({ per_page: String(perPage) })
  if (opts?.query && opts.query.trim()) params.set('search', opts.query.trim())

  try {
    const res = await fetch(`${base}/wp-json/wc/v3/products?${params.toString()}`, {
      headers: { Authorization: `Basic ${auth}` },
    })
    const data = (await res.json().catch(() => null)) as any
    if (!res.ok || !Array.isArray(data)) {
      return {
        success: false,
        message: data?.message || `WooCommerce returned HTTP ${res.status}.`,
        products: [],
      }
    }
    const items: RemoteProduct[] = data.map((p: any) => {
      const imgs = Array.isArray(p.images) ? p.images.map((i: any) => String(i.src || '')).filter(Boolean) : []
      return {
        external_id: String(p.id),
        title: String(p.name || 'WooCommerce Product'),
        description: stripHtml(p.description || p.short_description || ''),
        price: Number(p.sale_price || p.price || p.regular_price || 0) || 0,
        compare_at_price: p.sale_price && p.regular_price ? Number(p.regular_price) : undefined,
        currency: 'USD',
        main_image: imgs[0] || '',
        images: imgs,
        sku: String(p.sku || `WOO-${p.id}`),
        quantity: Number(p.stock_quantity ?? 20) || 20,
        category_name: Array.isArray(p.categories) && p.categories[0]?.name ? String(p.categories[0].name) : '',
        tags: Array.isArray(p.tags) ? p.tags.map((t: any) => String(t.name || '')).filter(Boolean) : [],
        external_url: String(p.permalink || base),
        platform: 'woocommerce',
      }
    })
    return {
      success: true,
      message: `Loaded ${items.length} product${items.length === 1 ? '' : 's'} from WooCommerce.`,
      products: items,
      total: items.length,
    }
  } catch (err: any) {
    return {
      success: false,
      message: `Failed to fetch WooCommerce products: ${err?.message || 'network error'}`,
      products: [],
    }
  }
}

// ---------------------------------------------------------------------------
// Public dispatcher functions
// ---------------------------------------------------------------------------
export async function testStoreConnection(platform: string, creds: StoreCreds): Promise<ConnectorResult> {
  if (platform === 'shopify') return shopifyTestConnection(creds)
  if (platform === 'ebay') return ebayTestConnection(creds)
  if (platform === 'cjdropshipping') return cjTestConnection(creds)
  if (platform === 'woocommerce') return woocommerceTestConnection(creds)
  const meta = PLATFORM_META[platform]
  return {
    success: false,
    message: meta ? `${meta.name} integration is coming soon. ${meta.helpText}` : 'Unknown platform.',
  }
}

export async function pushProductToStore(
  platform: string,
  creds: StoreCreds,
  product: ProductPushInput
): Promise<ConnectorResult> {
  if (platform === 'shopify') return shopifyPushProduct(creds, product)
  if (platform === 'ebay') return ebayPushProduct(creds, product)
  if (platform === 'cjdropshipping') return cjPushProduct(creds, product)
  if (platform === 'woocommerce') return woocommercePushProduct(creds, product)
  const meta = PLATFORM_META[platform]
  return {
    success: false,
    message: meta ? `${meta.name} push is coming soon and cannot sync products yet.` : 'Unknown platform.',
  }
}

export async function fetchStoreProducts(
  platform: string,
  creds: StoreCreds,
  opts?: { query?: string; limit?: number }
): Promise<FetchProductsResult> {
  if (platform === 'shopify') return shopifyFetchProducts(creds, opts)
  if (platform === 'ebay') return ebayFetchProducts(creds, opts)
  if (platform === 'cjdropshipping') return cjFetchProducts(creds, opts)
  if (platform === 'woocommerce') return woocommerceFetchProducts(creds, opts)
  const meta = PLATFORM_META[platform]
  return {
    success: false,
    message: meta ? `${meta.name} import is coming soon.` : 'Unknown platform.',
    products: [],
  }
}
