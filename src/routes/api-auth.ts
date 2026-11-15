import { Hono } from 'hono'
import { hashPassword, verifyPassword, generateToken, slugify } from '../lib/auth'
import firebaseConfig from '../../firebase-applet-config.json'

type Bindings = { DB: D1Database }
const api = new Hono<{ Bindings: Bindings }>()

const SESSION_DAYS = 30

api.post('/register', async (c) => {
  const body = await c.req.json().catch(() => null)
  if (!body) return c.json({ error: 'Invalid request body' }, 400)
  const { email, password, full_name, role, company_name, country, phone } = body

  if (!email || !password || !full_name || !role) {
    return c.json({ error: 'Missing required fields' }, 400)
  }
  if (password.length < 6) {
    return c.json({ error: 'Password must be at least 6 characters' }, 400)
  }
  const allowedRoles = ['buyer', 'dropshipper', 'manufacturer', 'wholesaler']
  if (!allowedRoles.includes(role)) {
    return c.json({ error: 'Invalid role' }, 400)
  }

  const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email.toLowerCase()).first()
  if (existing) return c.json({ error: 'Email already registered' }, 409)

  const passwordHash = await hashPassword(password)
  const result = await c.env.DB.prepare(
    `INSERT INTO users (email, password_hash, full_name, role, company_name, country, phone, is_verified)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
  )
    .bind(email.toLowerCase(), passwordHash, full_name, role, company_name || null, country || null, phone || null)
    .run()

  const userId = result.meta.last_row_id as number

  // Auto-create supplier profile for manufacturer/wholesaler
  if (role === 'manufacturer' || role === 'wholesaler') {
    const baseSlug = slugify(company_name || full_name)
    let slug = baseSlug
    let n = 1
    while (await c.env.DB.prepare('SELECT id FROM suppliers WHERE slug = ?').bind(slug).first()) {
      slug = `${baseSlug}-${n++}`
    }
    await c.env.DB.prepare(
      `INSERT INTO suppliers (user_id, company_name, slug, business_type, country, description)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
      .bind(userId, company_name || full_name, slug, role, country || 'Global', `${company_name || full_name} is a ${role} on GlobalTrade Hub.`)
      .run()
  }

  const token = generateToken()
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString()
  await c.env.DB.prepare('INSERT INTO sessions (user_id, token, expires_at) VALUES (?, ?, ?)').bind(userId, token, expiresAt).run()

  c.header(
    'Set-Cookie',
    `session_token=${token}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; SameSite=Lax`
  )
  return c.json({ success: true, user: { id: userId, email, full_name, role } })
})

api.post('/login', async (c) => {
  const body = await c.req.json().catch(() => null)
  if (!body) return c.json({ error: 'Invalid request body' }, 400)
  const { email, password } = body
  if (!email || !password) return c.json({ error: 'Missing email or password' }, 400)
  if (String(email).toLowerCase().endsWith('@demo.com')) {
    return c.json({ error: 'Demo sign-in is disabled. Please sign in with your account or Google.' }, 403)
  }

  const user = await c.env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email.toLowerCase()).first()
  if (!user) return c.json({ error: 'Invalid email or password' }, 401)

  const valid = await verifyPassword(password, user.password_hash as string)
  if (!valid) return c.json({ error: 'Invalid email or password' }, 401)

  const token = generateToken()
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString()
  await c.env.DB.prepare('INSERT INTO sessions (user_id, token, expires_at) VALUES (?, ?, ?)').bind(user.id, token, expiresAt).run()

  c.header(
    'Set-Cookie',
    `session_token=${token}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; SameSite=Lax`
  )
  return c.json({
    success: true,
    user: { id: user.id, email: user.email, full_name: user.full_name, role: user.role, company_name: user.company_name }
  })
})

api.post('/firebase', async (c) => {
  const body = await c.req.json().catch(() => null)
  const idToken = body?.idToken
  const preferredRole = body?.role
  if (!idToken || typeof idToken !== 'string') {
    return c.json({ error: 'idToken required' }, 400)
  }

  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken })
    }
  )
  const lookupData = await lookupRes.json<any>().catch(() => null)
  const fbUser = lookupData?.users?.[0]
  if (!lookupRes.ok || !fbUser?.email || !fbUser?.emailVerified) {
    return c.json({ error: 'Invalid or unverified Firebase token' }, 401)
  }

  const email = String(fbUser.email).toLowerCase()
  const fullName = String(fbUser.displayName || email.split('@')[0] || 'Trade Member')
  const allowedRoles = ['buyer', 'dropshipper', 'manufacturer', 'wholesaler']
  const role = allowedRoles.includes(preferredRole) ? preferredRole : 'buyer'

  let user: any = await c.env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first()
  if (!user) {
    const randomPass = await hashPassword(generateToken())
    const res = await c.env.DB.prepare(
      `INSERT INTO users (email, password_hash, full_name, role, is_verified) VALUES (?, ?, ?, ?, 1)`
    )
      .bind(email, randomPass, fullName, role)
      .run()
    const userId = res.meta.last_row_id as number

    if (role === 'manufacturer' || role === 'wholesaler') {
      const baseSlug = slugify(fullName) || 'supplier'
      let slug = baseSlug
      let n = 1
      while (await c.env.DB.prepare('SELECT id FROM suppliers WHERE slug = ?').bind(slug).first()) {
        slug = `${baseSlug}-${n++}`
      }
      await c.env.DB.prepare(
        `INSERT INTO suppliers (user_id, company_name, slug, business_type, country, description)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
        .bind(userId, fullName, slug, role, 'Global', `${fullName} is a ${role} on GlobalTrade Hub.`)
        .run()
    }
    user = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first()
  }

  const token = generateToken()
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString()
  await c.env.DB.prepare('INSERT INTO sessions (user_id, token, expires_at) VALUES (?, ?, ?)').bind(user.id, token, expiresAt).run()

  c.header(
    'Set-Cookie',
    `session_token=${token}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; SameSite=Lax`
  )
  return c.json({
    success: true,
    user: { id: user.id, email: user.email, full_name: user.full_name, role: user.role, company_name: user.company_name }
  })
})

api.post('/logout', async (c) => {
  const cookie = c.req.header('Cookie') || ''
  const match = cookie.match(/session_token=([^;]+)/)
  if (match) {
    await c.env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(decodeURIComponent(match[1])).run()
  }
  c.header('Set-Cookie', 'session_token=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax')
  return c.json({ success: true })
})

api.get('/me', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ user: null })
  return c.json({ user })
})

export default api
