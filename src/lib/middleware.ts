import type { Context, Next } from 'hono'
import {
  ADMIN_EMAIL,
  fsGetDoc,
  refreshFirebaseIdToken,
  verifyFirebaseIdToken,
} from './firestore-rest'

export interface AppUser {
  id: string
  uid: string
  email: string
  full_name: string
  role: string
  company_name?: string
  country?: string
  is_admin?: boolean
}

export type AppBindings = {
  STRIPE_SECRET_KEY?: string
}

export type AppVariables = {
  user?: AppUser
  idToken?: string
}

export function getCookie(c: Context, name: string): string | undefined {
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

export function setAuthCookies(c: Context, idToken: string, refreshToken?: string) {
  c.header(
    'Set-Cookie',
    `fb_id_token=${encodeURIComponent(idToken)}; Path=/; Max-Age=3500; HttpOnly; SameSite=Lax`,
    { append: true }
  )
  if (refreshToken) {
    c.header(
      'Set-Cookie',
      `fb_refresh_token=${encodeURIComponent(refreshToken)}; Path=/; Max-Age=${30 * 86400}; HttpOnly; SameSite=Lax`,
      { append: true }
    )
  }
}

export function clearAuthCookies(c: Context) {
  c.header('Set-Cookie', 'fb_id_token=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax', { append: true })
  c.header('Set-Cookie', 'fb_refresh_token=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax', { append: true })
  // Clean up any legacy cookie from prior D1 sessions
  c.header('Set-Cookie', 'session_token=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax', { append: true })
}

// Attaches c.var.user & c.var.idToken if a valid Firebase ID token cookie/header exists
export async function attachUser(c: Context, next: Next) {
  if (c.req.path.startsWith('/static/') || c.req.path.startsWith('/assets/')) {
    await next()
    return
  }

  const authHeader = c.req.header('Authorization')
  let idToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : getCookie(c, 'fb_id_token')
  const refreshToken = getCookie(c, 'fb_refresh_token')

  let verified = idToken ? await verifyFirebaseIdToken(idToken) : null

  if (!verified && refreshToken) {
    const refreshed = await refreshFirebaseIdToken(refreshToken)
    if (refreshed) {
      idToken = refreshed.idToken
      verified = await verifyFirebaseIdToken(idToken)
      if (verified) {
        setAuthCookies(c, refreshed.idToken, refreshed.refreshToken)
      }
    }
  }

  if (verified && idToken) {
    const profileDoc = await fsGetDoc(`userProfiles/${verified.uid}`, idToken).catch(() => null)
    const p = profileDoc?.data
    c.set('idToken', idToken)
    c.set('user', {
      id: verified.uid,
      uid: verified.uid,
      email: verified.email,
      full_name: String(p?.fullName || verified.displayName),
      role: String(p?.role || 'buyer'),
      company_name: p?.companyName ? String(p.companyName) : undefined,
      country: p?.country ? String(p.country) : undefined,
      is_admin: verified.emailVerified && verified.email === ADMIN_EMAIL,
    } as AppUser)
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
