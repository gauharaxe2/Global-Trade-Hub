import type { Database as SqlJsDatabase, SqlJsStatic, SqlValue, Statement } from 'sql.js'

const DEFAULT_META = {
  duration: 0,
  size_after: 0,
  rows_read: 0,
  rows_written: 0,
  last_row_id: 0,
  changed_db: false,
  changes: 0,
}

function sanitizeParam(value: unknown): SqlValue {
  if (value === undefined || value === null) return null
  if (typeof value === 'boolean') return value ? 1 : 0
  if (typeof value === 'number' || typeof value === 'string') return value
  if (typeof value === 'bigint') return Number(value)
  if (value instanceof Uint8Array) return value
  return String(value)
}

function sanitizeParams(values: unknown[]): SqlValue[] {
  return values.map(sanitizeParam)
}

async function loadSqlJs(): Promise<SqlJsStatic> {
  const mod: any = await import('sql.js/dist/sql-wasm-inline.js')
  const initFn = mod?.default?.default || mod?.default || mod
  if (typeof initFn !== 'function') {
    throw new Error('Failed to load sql.js initializer')
  }
  return initFn()
}

class SqlJsPreparedStatement implements D1PreparedStatement {
  private readonly db: SqlJsDatabase
  private readonly sql: string
  private readonly params: SqlValue[]

  constructor(db: SqlJsDatabase, sql: string, params: SqlValue[] = []) {
    this.db = db
    this.sql = sql
    this.params = params
  }

  bind(...values: unknown[]): D1PreparedStatement {
    return new SqlJsPreparedStatement(this.db, this.sql, sanitizeParams(values))
  }

  private createBoundStatement(): Statement {
    const stmt = this.db.prepare(this.sql)
    if (this.params.length > 0) {
      stmt.bind(this.params)
    }
    return stmt
  }

  async first<T = unknown>(colName: string): Promise<T | null>
  async first<T = Record<string, unknown>>(): Promise<T | null>
  async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
    const stmt = this.createBoundStatement()
    try {
      if (!stmt.step()) return null
      const row = stmt.getAsObject() as Record<string, unknown>
      if (colName !== undefined) {
        return (row[colName] ?? null) as T | null
      }
      return row as T
    } finally {
      stmt.free()
    }
  }

  async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const stmt = this.createBoundStatement()
    const results: T[] = []
    try {
      while (stmt.step()) {
        results.push(stmt.getAsObject() as T)
      }
      return {
        results,
        success: true,
        meta: {
          ...DEFAULT_META,
          rows_read: results.length,
        },
      }
    } finally {
      stmt.free()
    }
  }

  async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const stmt = this.createBoundStatement()
    const results: T[] = []
    try {
      while (stmt.step()) {
        results.push(stmt.getAsObject() as T)
      }
    } finally {
      stmt.free()
    }
    const changes = this.db.getRowsModified()
    const idQuery = this.db.exec('SELECT last_insert_rowid()')
    const lastRowId = Number(idQuery[0]?.values?.[0]?.[0] ?? 0)
    return {
      results,
      success: true,
      meta: {
        ...DEFAULT_META,
        changes,
        rows_written: changes,
        last_row_id: lastRowId,
        changed_db: changes > 0,
      },
    }
  }

  async raw<T = unknown[]>(options: { columnNames: true }): Promise<[string[], ...T[]]>
  async raw<T = unknown[]>(options?: { columnNames?: false }): Promise<T[]>
  async raw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[] | [string[], ...T[]]> {
    const stmt = this.createBoundStatement()
    try {
      const rows: T[] = []
      let cols: string[] | null = null
      while (stmt.step()) {
        if (options?.columnNames && cols === null) {
          cols = stmt.getColumnNames()
        }
        rows.push(stmt.get() as T)
      }
      if (options?.columnNames) {
        return [cols ?? stmt.getColumnNames(), ...rows]
      }
      return rows
    } finally {
      stmt.free()
    }
  }
}

export function wrapSqlJsAsD1(db: SqlJsDatabase): D1Database {
  const session: D1DatabaseSession = {
    prepare(query: string) {
      return new SqlJsPreparedStatement(db, query)
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      return d1.batch<T>(statements)
    },
    getBookmark(): D1SessionBookmark | null {
      return null
    },
  }

  const d1: D1Database = {
    prepare(query: string): D1PreparedStatement {
      return new SqlJsPreparedStatement(db, query)
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const results: D1Result<T>[] = []
      db.run('BEGIN')
      try {
        for (const stmt of statements) {
          results.push(await stmt.run<T>())
        }
        db.run('COMMIT')
        return results
      } catch (err) {
        try {
          db.run('ROLLBACK')
        } catch {
          // ignore rollback error if transaction already closed
        }
        throw err
      }
    },
    async exec(query: string): Promise<D1ExecResult> {
      db.exec(query)
      return { count: 1, duration: 0 }
    },
    withSession(): D1DatabaseSession {
      return session
    },
    async dump(): Promise<ArrayBuffer> {
      const exported = db.export()
      return exported.buffer.slice(exported.byteOffset, exported.byteOffset + exported.byteLength) as ArrayBuffer
    },
  }

  return d1
}

export async function createD1FallbackDatabase(): Promise<D1Database> {
  const SQL = await loadSqlJs()
  const db = new SQL.Database()
  db.run('PRAGMA foreign_keys = OFF;')
  return wrapSqlJsAsD1(db)
}

let cachedFallbackDbPromise: Promise<D1Database> | null = null

export async function getFallbackD1(): Promise<D1Database> {
  if (!cachedFallbackDbPromise) {
    cachedFallbackDbPromise = createD1FallbackDatabase().catch((err) => {
      cachedFallbackDbPromise = null
      throw err
    })
  }
  return cachedFallbackDbPromise
}
