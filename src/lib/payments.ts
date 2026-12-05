// Payment gateway helpers — Stripe Checkout via REST API (Workers-compatible, no Node SDK)
// Falls back to a "demo" simulated payment mode when STRIPE_SECRET_KEY is not configured.

export interface StripeLineItem {
  name: string
  amount: number // in the given currency's smallest unit (e.g. cents for USD)
  currency: string
  quantity: number
}

function flattenToFormParams(obj: any, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  if (obj === null || obj === undefined) return out
  if (Array.isArray(obj)) {
    obj.forEach((item, i) => flattenToFormParams(item, prefix ? `${prefix}[${i}]` : `${i}`, out))
  } else if (typeof obj === 'object') {
    for (const key of Object.keys(obj)) {
      flattenToFormParams(obj[key], prefix ? `${prefix}[${key}]` : key, out)
    }
  } else {
    out[prefix] = String(obj)
  }
  return out
}

function toFormBody(obj: any): string {
  const params = flattenToFormParams(obj)
  return Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&')
}

export async function createStripeCheckoutSession(
  secretKey: string,
  opts: {
    lineItems: StripeLineItem[]
    successUrl: string
    cancelUrl: string
    customerEmail?: string
    metadata?: Record<string, string>
  }
): Promise<{ id: string; url: string }> {
  const payload = {
    mode: 'payment',
    success_url: opts.successUrl,
    cancel_url: opts.cancelUrl,
    customer_email: opts.customerEmail,
    line_items: opts.lineItems.map((li) => ({
      quantity: li.quantity,
      price_data: {
        currency: li.currency.toLowerCase(),
        unit_amount: Math.round(li.amount * 100),
        product_data: { name: li.name }
      }
    })),
    metadata: opts.metadata || {}
  }

  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: toFormBody(payload)
  })

  const data = (await res.json()) as any
  if (!res.ok) {
    throw new Error(data?.error?.message || 'Failed to create Stripe checkout session')
  }
  return { id: data.id, url: data.url }
}

export async function retrieveStripeSession(secretKey: string, sessionId: string): Promise<any> {
  const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
    headers: { Authorization: `Bearer ${secretKey}` }
  })
  const data = (await res.json()) as any
  if (!res.ok) throw new Error(data?.error?.message || 'Failed to retrieve Stripe session')
  return data
}
