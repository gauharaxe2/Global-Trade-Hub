import app from '../src/index'
import { getFallbackD1 } from '../src/lib/d1-fallback'

async function handleRequest(req: Request): Promise<Response> {
  const DB = await getFallbackD1()
  const envProc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
  const STRIPE_SECRET_KEY = envProc?.env?.STRIPE_SECRET_KEY
  return app.fetch(req, { DB, STRIPE_SECRET_KEY })
}

export const GET = handleRequest
export const POST = handleRequest
export const PUT = handleRequest
export const PATCH = handleRequest
export const DELETE = handleRequest
export const OPTIONS = handleRequest
export const HEAD = handleRequest
