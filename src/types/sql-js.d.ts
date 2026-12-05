declare module 'sql.js' {
  export type SqlValue = string | number | null | Uint8Array

  export interface Statement {
    bind(values?: readonly SqlValue[] | null): boolean
    step(): boolean
    getAsObject(): Record<string, SqlValue>
    get(): SqlValue[]
    getColumnNames(): string[]
    free(): void
  }

  export interface Database {
    prepare(sql: string): Statement
    run(sql: string, params?: readonly SqlValue[]): Database
    exec(sql: string): Array<{ columns: string[]; values: SqlValue[][] }>
    getRowsModified(): number
    export(): Uint8Array
  }

  export interface SqlJsStatic {
    Database: new (data?: ArrayLike<number> | null) => Database
  }

  export default function initSqlJs(config?: unknown): Promise<SqlJsStatic>
}

declare module 'sql.js/dist/sql-wasm-inline.js' {
  import initSqlJs from 'sql.js'
  const init: typeof initSqlJs
  export default init
}
