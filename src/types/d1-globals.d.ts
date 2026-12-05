// Minimal Cloudflare D1 shapes used by the offline sql.js fallback.
// The live Vercel app does not construct these; they keep the fallback typed
// after @cloudflare/workers-types was removed.

interface D1Meta {
  duration: number
  size_after: number
  rows_read: number
  rows_written: number
  last_row_id: number
  changed_db: boolean
  changes: number
}

interface D1Result<T = unknown> {
  results: T[]
  success: boolean
  meta: D1Meta
}

interface D1ExecResult {
  count: number
  duration: number
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement
  first<T = unknown>(colName: string): Promise<T | null>
  first<T = Record<string, unknown>>(): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>
  raw<T = unknown[]>(options: { columnNames: true }): Promise<[string[], ...T[]]>
  raw<T = unknown[]>(options?: { columnNames?: false }): Promise<T[]>
}

type D1SessionBookmark = string

interface D1DatabaseSession {
  prepare(query: string): D1PreparedStatement
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>
  getBookmark(): D1SessionBookmark | null
}

interface D1Database {
  prepare(query: string): D1PreparedStatement
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>
  exec(query: string): Promise<D1ExecResult>
  withSession(): D1DatabaseSession
  dump(): Promise<ArrayBuffer>
}
