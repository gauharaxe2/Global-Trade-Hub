import firebaseConfig from '../../firebase-applet-config.json'

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId
export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId
export const FIREBASE_API_KEY = firebaseConfig.apiKey
export const ADMIN_EMAIL = 'axe426622@gmail.com'

const DOCS_ROOT = `projects/${FIREBASE_PROJECT_ID}/databases/${FIRESTORE_DATABASE_ID}/documents`
const REST_BASE = `https://firestore.googleapis.com/v1/${DOCS_ROOT}`

export enum FirestoreOp {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export class FirestoreApiError extends Error {
  status: number
  code: string
  path: string
  operation: FirestoreOp

  constructor(message: string, status: number, code: string, operation: FirestoreOp, path: string) {
    super(message)
    this.name = 'FirestoreApiError'
    this.status = status
    this.code = code
    this.operation = operation
    this.path = path
  }
}

export type FsValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { stringValue: string }
  | { arrayValue: { values?: FsValue[] } }
  | { mapValue: { fields?: Record<string, FsValue> } }

export interface FsDocument {
  name: string
  fields?: Record<string, FsValue>
  createTime?: string
  updateTime?: string
}

export interface DecodedDoc<T = Record<string, any>> {
  _id: string
  _path: string
  data: T
}

export function generateNumericId(): string {
  const tsPart = Math.floor(Date.now() / 10)
  const randPart = Math.floor(Math.random() * 100)
  return String(tsPart * 100 + randPart)
}

export function sanitizeDocId(raw: string | number): string {
  return String(raw)
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 128)
}

export function docName(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '')
  return `${DOCS_ROOT}/${clean}`
}

export function toFsValue(val: unknown): FsValue {
  if (val === null || val === undefined) {
    return { nullValue: null }
  }
  if (val instanceof Date) {
    return { timestampValue: val.toISOString() }
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val }
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { doubleValue: 0 }
    if (Number.isInteger(val) && Math.abs(val) <= Number.MAX_SAFE_INTEGER) {
      return { integerValue: String(val) }
    }
    return { doubleValue: val }
  }
  if (typeof val === 'string') {
    return { stringValue: val }
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((v) => toFsValue(v)) } }
  }
  if (typeof val === 'object') {
    const fields: Record<string, FsValue> = {}
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFsValue(v)
      }
    }
    return { mapValue: { fields } }
  }
  return { stringValue: String(val) }
}

export function toFsFields(obj: Record<string, unknown>): Record<string, FsValue> {
  const fields: Record<string, FsValue> = {}
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      fields[k] = toFsValue(v)
    }
  }
  return fields
}

export function fromFsValue(val: FsValue | undefined): any {
  if (!val) return undefined
  if ('nullValue' in val) return null
  if ('booleanValue' in val) return val.booleanValue
  if ('integerValue' in val) return Number(val.integerValue)
  if ('doubleValue' in val) return Number(val.doubleValue)
  if ('timestampValue' in val) return val.timestampValue
  if ('stringValue' in val) return val.stringValue
  if ('arrayValue' in val) {
    return (val.arrayValue.values || []).map((item) => fromFsValue(item))
  }
  if ('mapValue' in val) {
    const out: Record<string, any> = {}
    for (const [k, v] of Object.entries(val.mapValue.fields || {})) {
      out[k] = fromFsValue(v)
    }
    return out
  }
  return undefined
}

export function fromFsDoc<T = Record<string, any>>(doc: FsDocument): DecodedDoc<T> {
  const prefix = `${DOCS_ROOT}/`
  const relPath = doc.name.startsWith(prefix) ? doc.name.slice(prefix.length) : doc.name
  const segments = relPath.split('/')
  const id = segments[segments.length - 1] || ''
  const data: Record<string, any> = {}
  for (const [k, v] of Object.entries(doc.fields || {})) {
    data[k] = fromFsValue(v)
  }
  if (!data.id) data.id = id
  return { _id: id, _path: relPath, data: data as T }
}

function authHeaders(idToken?: string): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (idToken) {
    headers['Authorization'] = `Bearer ${idToken}`
  }
  return headers
}

async function parseError(res: Response, operation: FirestoreOp, path: string): Promise<FirestoreApiError> {
  const payload = await res.json().catch(() => null) as any
  const errObj = Array.isArray(payload) ? payload[0]?.error : payload?.error
  const message = errObj?.message || `Firestore ${operation} failed (${res.status})`
  const code = errObj?.status || String(res.status)
  return new FirestoreApiError(message, res.status, code, operation, path)
}

export async function fsGetDoc<T = Record<string, any>>(
  relativePath: string,
  idToken?: string
): Promise<DecodedDoc<T> | null> {
  const clean = relativePath.replace(/^\/+/, '')
  const url = `${REST_BASE}/${clean}?key=${encodeURIComponent(FIREBASE_API_KEY)}`
  const res = await fetch(url, {
    method: 'GET',
    headers: authHeaders(idToken),
  })
  if (res.status === 404) return null
  if (!res.ok) {
    throw await parseError(res, FirestoreOp.GET, clean)
  }
  const doc = (await res.json()) as FsDocument
  return fromFsDoc<T>(doc)
}

export interface FsWhereFilter {
  field: string
  op: 'EQUAL' | 'NOT_EQUAL' | 'LESS_THAN' | 'LESS_THAN_OR_EQUAL' | 'GREATER_THAN' | 'GREATER_THAN_OR_EQUAL' | 'IN'
  value: unknown
}

export interface FsQueryOptions {
  parentPath?: string
  collectionId: string
  where?: FsWhereFilter[]
  limit?: number
  idToken?: string
}

export async function fsRunQuery<T = Record<string, any>>(opts: FsQueryOptions): Promise<DecodedDoc<T>[]> {
  const parent = opts.parentPath
    ? `${REST_BASE}/${opts.parentPath.replace(/^\/+/, '')}`
    : REST_BASE
  const url = `${parent}:runQuery?key=${encodeURIComponent(FIREBASE_API_KEY)}`

  const structuredQuery: Record<string, any> = {
    from: [{ collectionId: opts.collectionId }],
  }

  if (opts.where && opts.where.length === 1) {
    const f = opts.where[0]
    structuredQuery.where = {
      fieldFilter: {
        field: { fieldPath: f.field },
        op: f.op,
        value: toFsValue(f.value),
      },
    }
  } else if (opts.where && opts.where.length > 1) {
    structuredQuery.where = {
      compositeFilter: {
        op: 'AND',
        filters: opts.where.map((f) => ({
          fieldFilter: {
            field: { fieldPath: f.field },
            op: f.op,
            value: toFsValue(f.value),
          },
        })),
      },
    }
  }

  if (opts.limit && opts.limit > 0) {
    structuredQuery.limit = opts.limit
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: authHeaders(opts.idToken),
    body: JSON.stringify({ structuredQuery }),
  })

  if (!res.ok) {
    const path = opts.parentPath ? `${opts.parentPath}/${opts.collectionId}` : opts.collectionId
    throw await parseError(res, FirestoreOp.LIST, path)
  }

  const rows = (await res.json()) as Array<{ document?: FsDocument }>
  const docs: DecodedDoc<T>[] = []
  for (const row of rows) {
    if (row.document) {
      docs.push(fromFsDoc<T>(row.document))
    }
  }
  return docs
}

export interface FsCommitWrite {
  type: 'create' | 'set' | 'update' | 'delete'
  path: string
  data?: Record<string, unknown>
  serverTimestampFields?: string[]
  updateMask?: string[]
}

export async function fsCommit(writes: FsCommitWrite[], idToken?: string): Promise<void> {
  if (!writes.length) return
  const url = `${REST_BASE}:commit?key=${encodeURIComponent(FIREBASE_API_KEY)}`

  const restWrites = writes.map((w) => {
    const name = docName(w.path)
    if (w.type === 'delete') {
      return { delete: name }
    }
    const fields = toFsFields(w.data || {})
    const writeObj: Record<string, any> = {
      update: { name, fields },
    }
    if (w.type === 'create') {
      writeObj.currentDocument = { exists: false }
    } else if (w.type === 'update') {
      writeObj.currentDocument = { exists: true }
      const maskFields = w.updateMask ?? Object.keys(fields)
      writeObj.updateMask = { fieldPaths: maskFields }
    }
    if (w.serverTimestampFields && w.serverTimestampFields.length > 0) {
      writeObj.updateTransforms = w.serverTimestampFields.map((fieldPath) => ({
        fieldPath,
        setToServerValue: 'REQUEST_TIME',
      }))
    }
    return writeObj
  })

  const res = await fetch(url, {
    method: 'POST',
    headers: authHeaders(idToken),
    body: JSON.stringify({ writes: restWrites }),
  })

  if (!res.ok) {
    throw await parseError(res, FirestoreOp.WRITE, writes[0]?.path || 'batch')
  }
}

export async function fsCreateDoc(
  relativePath: string,
  data: Record<string, unknown>,
  serverTimestampFields: string[] = [],
  idToken?: string
): Promise<void> {
  await fsCommit([{ type: 'create', path: relativePath, data, serverTimestampFields }], idToken)
}

export async function fsSetDoc(
  relativePath: string,
  data: Record<string, unknown>,
  serverTimestampFields: string[] = [],
  idToken?: string
): Promise<void> {
  await fsCommit([{ type: 'set', path: relativePath, data, serverTimestampFields }], idToken)
}

export async function fsUpdateDoc(
  relativePath: string,
  data: Record<string, unknown>,
  serverTimestampFields: string[] = [],
  idToken?: string
): Promise<void> {
  await fsCommit(
    [
      {
        type: 'update',
        path: relativePath,
        data,
        updateMask: Object.keys(data).filter((k) => data[k] !== undefined),
        serverTimestampFields,
      },
    ],
    idToken
  )
}

export async function fsDeleteDoc(relativePath: string, idToken?: string): Promise<void> {
  await fsCommit([{ type: 'delete', path: relativePath }], idToken)
}

// ---- Firebase Auth REST helpers ----

export interface VerifiedFirebaseUser {
  uid: string
  email: string
  emailVerified: boolean
  displayName: string
  photoUrl?: string
}

const tokenCache = new Map<string, { user: VerifiedFirebaseUser; expiresAt: number }>()

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser | null> {
  if (!idToken || typeof idToken !== 'string') return null
  const cached = tokenCache.get(idToken)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.user
  }
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    )
    if (!res.ok) return null
    const payload = (await res.json()) as any
    const u = payload?.users?.[0]
    if (!u?.localId || !u?.email) return null
    const verified: VerifiedFirebaseUser = {
      uid: String(u.localId),
      email: String(u.email).toLowerCase(),
      emailVerified: Boolean(u.emailVerified),
      displayName: String(u.displayName || String(u.email).split('@')[0] || 'Trade Member'),
      photoUrl: u.photoUrl ? String(u.photoUrl) : undefined,
    }
    tokenCache.set(idToken, { user: verified, expiresAt: Date.now() + 60_000 })
    if (tokenCache.size > 200) {
      const firstKey = tokenCache.keys().next().value
      if (firstKey) tokenCache.delete(firstKey)
    }
    return verified
  } catch {
    return null
  }
}

export async function refreshFirebaseIdToken(
  refreshToken: string
): Promise<{ idToken: string; refreshToken: string } | null> {
  if (!refreshToken) return null
  try {
    const res = await fetch(
      `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
        }).toString(),
      }
    )
    if (!res.ok) return null
    const data = (await res.json()) as any
    if (!data?.id_token) return null
    return {
      idToken: String(data.id_token),
      refreshToken: String(data.refresh_token || refreshToken),
    }
  } catch {
    return null
  }
}

export async function firebasePasswordAuth(
  mode: 'signIn' | 'signUp',
  email: string,
  password: string
): Promise<{ ok: true; idToken: string; refreshToken: string; uid: string } | { ok: false; error: string }> {
  const endpoint = mode === 'signIn' ? 'accounts:signInWithPassword' : 'accounts:signUp'
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/${endpoint}?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  )
  const data = (await res.json().catch(() => null)) as any
  if (!res.ok || !data?.idToken) {
    const code = String(data?.error?.message || 'AUTH_FAILED')
    if (code.includes('OPERATION_NOT_ALLOWED') || code.includes('CONFIGURATION_NOT_FOUND')) {
      return {
        ok: false,
        error: 'Email/password sign-in is not enabled on this Firebase project. Please use "Continue with Google".',
      }
    }
    if (code.includes('EMAIL_EXISTS')) {
      return { ok: false, error: 'Email already registered. Please sign in instead.' }
    }
    if (code.includes('INVALID_LOGIN_CREDENTIALS') || code.includes('INVALID_PASSWORD') || code.includes('EMAIL_NOT_FOUND')) {
      return { ok: false, error: 'Invalid email or password.' }
    }
    return { ok: false, error: 'Authentication failed. Please try "Continue with Google".' }
  }
  return {
    ok: true,
    idToken: String(data.idToken),
    refreshToken: String(data.refreshToken || ''),
    uid: String(data.localId),
  }
}
