import type { Hono } from 'hono'
import type { AppBindings, AppVariables } from '../src/lib/middleware'

// Type stub for the esbuild output of scripts/bundle-server.mjs.
declare const app: Hono<{ Bindings: AppBindings; Variables: AppVariables }>
export default app
