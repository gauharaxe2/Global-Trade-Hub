import { Hono } from 'hono'
import {
  ADMIN_EMAIL,
  firebasePasswordAuth,
  fsRunQuery,
  verifyFirebaseIdToken,
} from '../lib/firestore-rest'
import {
  ensureUserProfileInFirestore,
  seedCatalogToFirestore,
} from '../lib/firestore-data'
import {
  clearAuthCookies,
  setAuthCookies,
  type AppBindings,
  type AppVariables,
} from '../lib/middleware'

const api = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

api.post('/register', async (c) => {
  const body = await c.req.json().catch(() => null)
  if (!body) return c.json({ error: 'Invalid request body' }, 400)
  const { email, password, full_name, role, company_name, country, phone } = body

  if (!email || !password || !full_name || !role) {
    return c.json({ error: 'Missing required fields' }, 400)
  }
  if (String(email).toLowerCase().endsWith('@demo.com')) {
    return c.json({ error: 'Demo accounts are disabled. Please use your real account or Continue with Google.' }, 403)
  }
  if (String(password).length < 6) {
    return c.json({ error: 'Password must be at least 6 characters' }, 400)
  }
  const allowedRoles = ['buyer', 'dropshipper', 'manufacturer', 'wholesaler']
  if (!allowedRoles.includes(role)) {
    return c.json({ error: 'Invalid role' }, 400)
  }

  const authRes = await firebasePasswordAuth('signUp', String(email).toLowerCase(), String(password))
  if (!authRes.ok) {
    return c.json({ error: authRes.error }, 400)
  }

  setAuthCookies(c, authRes.idToken, authRes.refreshToken)
  return c.json({
    success: true,
    user: {
      id: authRes.uid,
      uid: authRes.uid,
      email: String(email).toLowerCase(),
      full_name: String(full_name),
      role,
      company_name: company_name || undefined,
      country: country || undefined,
      phone: phone || undefined,
    },
  })
})

api.post('/login', async (c) => {
  const body = await c.req.json().catch(() => null)
  if (!body) return c.json({ error: 'Invalid request body' }, 400)
  const { email, password } = body
  if (!email || !password) return c.json({ error: 'Missing email or password' }, 400)
  if (String(email).toLowerCase().endsWith('@demo.com')) {
    return c.json({ error: 'Demo sign-in is disabled. Please sign in with your account or Google.' }, 403)
  }

  const authRes = await firebasePasswordAuth('signIn', String(email).toLowerCase(), String(password))
  if (!authRes.ok) {
    return c.json({ error: authRes.error }, 401)
  }

  const verified = await verifyFirebaseIdToken(authRes.idToken)
  let user: any = {
    id: authRes.uid,
    uid: authRes.uid,
    email: String(email).toLowerCase(),
    full_name: verified?.displayName || String(email).split('@')[0],
    role: 'buyer',
  }
  if (verified?.emailVerified) {
    user = await ensureUserProfileInFirestore({
      uid: verified.uid,
      email: verified.email,
      fullName: verified.displayName,
      idToken: authRes.idToken,
    }).catch(() => user)
  }

  setAuthCookies(c, authRes.idToken, authRes.refreshToken)
  return c.json({ success: true, user })
})

api.post('/firebase', async (c) => {
  const body = await c.req.json().catch(() => null)
  const idToken = body?.idToken
  const refreshToken = typeof body?.refreshToken === 'string' ? body.refreshToken : undefined
  const preferredRole = body?.role
  if (!idToken || typeof idToken !== 'string') {
    return c.json({ error: 'idToken required' }, 400)
  }

  const verified = await verifyFirebaseIdToken(idToken)
  if (!verified || !verified.emailVerified) {
    return c.json({ error: 'Invalid or unverified Firebase token' }, 401)
  }

  const user = await ensureUserProfileInFirestore({
    uid: verified.uid,
    email: verified.email,
    fullName: verified.displayName,
    role: typeof preferredRole === 'string' ? preferredRole : undefined,
    companyName: typeof body?.company_name === 'string' ? body.company_name : undefined,
    country: typeof body?.country === 'string' ? body.country : undefined,
    phone: typeof body?.phone === 'string' ? body.phone : undefined,
    idToken,
  })

  // If the admin signs in and Firestore categories collection is empty, automatically seed the catalog
  if (verified.email === ADMIN_EMAIL) {
    try {
      const existingCats = await fsRunQuery({ collectionId: 'categories', limit: 1, idToken })
      if (existingCats.length === 0) {
        await seedCatalogToFirestore(idToken, verified.uid)
      }
    } catch {
      // Non-fatal; admin can retry via POST /api/auth/seed-catalog
    }
  }

  setAuthCookies(c, idToken, refreshToken)
  return c.json({
    success: true,
    user: {
      ...user,
      is_admin: verified.email === ADMIN_EMAIL,
    },
  })
})

// Admin-only endpoint to populate/refresh the initial B2B catalog in Firestore
api.post('/seed-catalog', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken || !user.is_admin) {
    return c.json({ error: 'Admin Firebase account required' }, 403)
  }
  try {
    const counts = await seedCatalogToFirestore(idToken, user.uid)
    return c.json({ success: true, seeded: counts })
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to seed catalog to Firestore' }, 500)
  }
})

api.post('/logout', async (c) => {
  clearAuthCookies(c)
  return c.json({ success: true })
})

api.get('/me', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ user: null })
  return c.json({ user })
})

export default api
