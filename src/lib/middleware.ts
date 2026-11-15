import type { Context, Next } from 'hono'

export interface AppUser {
  id: number
  email: string
  full_name: string
  role: string
  company_name?: string
  country?: string
}

function getCookie(c: Context, name: string): string | undefined {
  const header = c.req.header('Cookie')
  if (!header) return undefined
  const parts = header.split(';').map((p) => p.trim())
  for (const p of parts) {
    const idx = p.indexOf('=')
    if (idx === -1) continue
    const k = p.substring(0, idx)
    const v = p.substring(idx + 1)
    if (k === name) return decodeURIComponent(v)
  }
  return undefined
}

// Attaches c.var.user if a valid session cookie exists (does not block if absent)
export async function attachUser(c: Context, next: Next) {
  const token = getCookie(c, 'session_token')
  const DB = c.env?.DB as D1Database | undefined
  if (token && DB) {
    const session = await DB.prepare(
      `SELECT s.user_id, u.id, u.email, u.full_name, u.role, u.company_name, u.country
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > datetime('now')`
    )
      .bind(token)
      .first()
    if (session) {
      c.set('user', {
        id: session.id,
        email: session.email,
        full_name: session.full_name,
        role: session.role,
        company_name: session.company_name,
        country: session.country
      } as AppUser)
    }
  }
  await next()
}

export async function requireAuth(c: Context, next: Next) {
  const user = c.get('user')
  if (!user) {
    if (c.req.path.startsWith('/api/')) {
      return c.json({ error: 'Unauthorized' }, 401)
    }
    return c.redirect('/login?redirect=' + encodeURIComponent(c.req.path))
  }
  await next()
}

export async function requireSeller(c: Context, next: Next) {
  const user = c.get('user') as AppUser | undefined
  if (!user || !['manufacturer', 'wholesaler'].includes(user.role)) {
    if (c.req.path.startsWith('/api/')) {
      return c.json({ error: 'Seller account required' }, 403)
    }
    return c.redirect('/login')
  }
  await next()
}
