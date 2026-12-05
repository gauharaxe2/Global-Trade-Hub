import build from '@hono/vite-build/node'
import devServer from '@hono/vite-dev-server'
import nodeAdapter from '@hono/vite-dev-server/node'
import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true
  },
  plugins: [
    build({
      entry: 'src/index.tsx',
      port: 3000
    }),
    devServer({
      adapter: nodeAdapter,
      entry: 'src/index.tsx'
    })
  ]
})
