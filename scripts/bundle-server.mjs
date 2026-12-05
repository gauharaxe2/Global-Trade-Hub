import { mkdir } from 'node:fs/promises'
import * as esbuild from 'esbuild'

// Vercel compiles api/index.ts alone and traces imports with NFT. Node ESM
// cannot resolve the extensionless TS/TSX graph under src/, which crashes
// every invocation with ERR_MODULE_NOT_FOUND. Ship one JavaScript bundle
// that the function can import with a real .js specifier.
await mkdir('build', { recursive: true })

await esbuild.build({
  entryPoints: ['src/index.tsx'],
  outfile: 'build/server.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  jsx: 'automatic',
  jsxImportSource: 'hono/jsx',
  legalComments: 'none',
  logLevel: 'info',
})
