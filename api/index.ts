// The deployed function must import the esbuild bundle, not `../src/index`.
// Vercel transpiles this file without bundling the TS/TSX graph, and Node ESM
// does not resolve that extensionless specifier (ERR_MODULE_NOT_FOUND).
import app from '../build/server.js'

async function handleRequest(req: Request): Promise<Response> {
  const envProc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
  const STRIPE_SECRET_KEY = envProc?.env?.STRIPE_SECRET_KEY
  return app.fetch(req, { STRIPE_SECRET_KEY })
}

export const GET = handleRequest
export const POST = handleRequest
export const PUT = handleRequest
export const PATCH = handleRequest
export const DELETE = handleRequest
export const OPTIONS = handleRequest
export const HEAD = handleRequest
