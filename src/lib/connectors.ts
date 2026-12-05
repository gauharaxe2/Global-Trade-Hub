// E-commerce platform connectors — on-demand REST calls (no background jobs, Workers-compatible)
// Each connector implements: testConnection() and pushProduct()
// Real implementations: Shopify (Admin REST API), WooCommerce (WP REST API)
// Amazon / eBay / Etsy / BigCommerce: registered as "coming soon" — connection is saved for
// record-keeping but sync/push calls return a clear not-yet-supported message rather than
// silently failing or fabricating data.

export interface StoreCreds {
  store_url?: string | null
  api_key?: string | null
  api_secret?: string | null
  access_token?: string | null
}

export interface ProductPushInput {
  title: string
  description?: string
  price: number
  currency?: string
  main_image?: string
  sku?: string
}

export interface ConnectorResult {
  success: boolean
  message: string
  external_id?: string
  external_url?: string
  raw?: any
}

export const SUPPORTED_LIVE_PLATFORMS = ['shopify', 'woocommerce']
export const ALL_PLATFORMS = ['shopify', 'woocommerce', 'amazon', 'ebay', 'etsy', 'bigcommerce']

export const PLATFORM_META: Record<string, { name: string; icon: string; live: boolean; helpText: string }> = {
  shopify: {
    name: 'Shopify',
    icon: 'fa-brands fa-shopify',
    live: true,
    helpText: 'Enter your store domain (e.g. my-store.myshopify.com) and a Custom App Admin API access token with write_products scope.'
  },
  woocommerce: {
    name: 'WooCommerce',
    icon: 'fa-brands fa-wordpress',
    live: true,
    helpText: 'Enter your store URL, and the Consumer Key / Consumer Secret from WooCommerce > Settings > Advanced > REST API.'
  },
  amazon: {
    name: 'Amazon Seller Central',
    icon: 'fa-brands fa-amazon',
    live: false,
    helpText: 'Amazon SP-API requires OAuth + AWS signing — coming soon. Your connection will be saved but sync is not yet available.'
  },
  ebay: {
    name: 'eBay',
    icon: 'fa-brands fa-ebay',
    live: false,
    helpText: 'eBay API integration coming soon. Your connection will be saved but sync is not yet available.'
  },
  etsy: {
    name: 'Etsy',
    icon: 'fa-brands fa-etsy',
    live: false,
    helpText: 'Etsy API integration coming soon. Your connection will be saved but sync is not yet available.'
  },
  bigcommerce: {
    name: 'BigCommerce',
    icon: 'fa-solid fa-cart-shopping',
    live: false,
    helpText: 'BigCommerce API integration coming soon. Your connection will be saved but sync is not yet available.'
  }
}

function normalizeShopifyDomain(url: string): string {
  let domain = url.trim().replace(/^https?:\/\//, '').replace(/\/$/, '')
  if (!domain.includes('.')) domain = `${domain}.myshopify.com`
  return domain
}

async function shopifyTestConnection(creds: StoreCreds): Promise<ConnectorResult> {
  if (!creds.store_url || !creds.access_token) {
    return { success: false, message: 'Store domain and Admin API access token are required.' }
  }
  const domain = normalizeShopifyDomain(creds.store_url)
  try {
    const res = await fetch(`https://${domain}/admin/api/2024-01/shop.json`, {
      headers: { 'X-Shopify-Access-Token': creds.access_token }
    })
    const data = (await res.json().catch(() => null)) as any
    if (!res.ok) {
      return { success: false, message: data?.errors ? String(data.errors) : `Shopify returned HTTP ${res.status}. Check your domain and access token.` }
    }
    return { success: true, message: `Connected to ${data?.shop?.name || domain} successfully.`, raw: data?.shop }
  } catch (err: any) {
    return { success: false, message: `Could not reach Shopify: ${err.message}` }
  }
}

async function shopifyPushProduct(creds: StoreCreds, product: ProductPushInput): Promise<ConnectorResult> {
  if (!creds.store_url || !creds.access_token) {
    return { success: false, message: 'Store domain and Admin API access token are required.' }
  }
  const domain = normalizeShopifyDomain(creds.store_url)
  try {
    const res = await fetch(`https://${domain}/admin/api/2024-01/products.json`, {
      method: 'POST',
      headers: {
        'X-Shopify-Access-Token': creds.access_token,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        product: {
          title: product.title,
          body_html: product.description || '',
          images: product.main_image ? [{ src: product.main_image }] : [],
          variants: [{ price: String(product.price), sku: product.sku || undefined }]
        }
      })
    })
    const data = (await res.json().catch(() => null)) as any
    if (!res.ok) {
      return { success: false, message: data?.errors ? JSON.stringify(data.errors) : `Shopify returned HTTP ${res.status}.` }
    }
    const p = data.product
    return {
      success: true,
      message: `Product created on Shopify (#${p.id}).`,
      external_id: String(p.id),
      external_url: `https://${domain.replace('.myshopify.com', '')}.myshopify.com/admin/products/${p.id}`,
      raw: p
    }
  } catch (err: any) {
    return { success: false, message: `Shopify push failed: ${err.message}` }
  }
}

function wooBaseUrl(storeUrl: string): string {
  return storeUrl.trim().replace(/\/$/, '')
}

async function woocommerceTestConnection(creds: StoreCreds): Promise<ConnectorResult> {
  if (!creds.store_url || !creds.api_key || !creds.api_secret) {
    return { success: false, message: 'Store URL, Consumer Key, and Consumer Secret are required.' }
  }
  const base = wooBaseUrl(creds.store_url)
  const auth = btoa(`${creds.api_key}:${creds.api_secret}`)
  try {
    const res = await fetch(`${base}/wp-json/wc/v3/system_status`, {
      headers: { Authorization: `Basic ${auth}` }
    })
    const data = (await res.json().catch(() => null)) as any
    if (!res.ok) {
      return { success: false, message: data?.message || `WooCommerce returned HTTP ${res.status}. Check your store URL and API keys.` }
    }
    return { success: true, message: `Connected to ${base} successfully.`, raw: { environment: data?.environment?.home_url } }
  } catch (err: any) {
    return { success: false, message: `Could not reach WooCommerce store: ${err.message}` }
  }
}

async function woocommercePushProduct(creds: StoreCreds, product: ProductPushInput): Promise<ConnectorResult> {
  if (!creds.store_url || !creds.api_key || !creds.api_secret) {
    return { success: false, message: 'Store URL, Consumer Key, and Consumer Secret are required.' }
  }
  const base = wooBaseUrl(creds.store_url)
  const auth = btoa(`${creds.api_key}:${creds.api_secret}`)
  try {
    const res = await fetch(`${base}/wp-json/wc/v3/products`, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: product.title,
        type: 'simple',
        regular_price: String(product.price),
        description: product.description || '',
        sku: product.sku || undefined,
        images: product.main_image ? [{ src: product.main_image }] : []
      })
    })
    const data = (await res.json().catch(() => null)) as any
    if (!res.ok) {
      return { success: false, message: data?.message || `WooCommerce returned HTTP ${res.status}.` }
    }
    return {
      success: true,
      message: `Product created on WooCommerce (#${data.id}).`,
      external_id: String(data.id),
      external_url: data.permalink,
      raw: data
    }
  } catch (err: any) {
    return { success: false, message: `WooCommerce push failed: ${err.message}` }
  }
}

export async function testStoreConnection(platform: string, creds: StoreCreds): Promise<ConnectorResult> {
  if (platform === 'shopify') return shopifyTestConnection(creds)
  if (platform === 'woocommerce') return woocommerceTestConnection(creds)
  const meta = PLATFORM_META[platform]
  return {
    success: false,
    message: meta ? `${meta.name} integration is coming soon. ${meta.helpText}` : 'Unknown platform.'
  }
}

export async function pushProductToStore(platform: string, creds: StoreCreds, product: ProductPushInput): Promise<ConnectorResult> {
  if (platform === 'shopify') return shopifyPushProduct(creds, product)
  if (platform === 'woocommerce') return woocommercePushProduct(creds, product)
  const meta = PLATFORM_META[platform]
  return {
    success: false,
    message: meta ? `${meta.name} push is coming soon and cannot sync products yet.` : 'Unknown platform.'
  }
}
