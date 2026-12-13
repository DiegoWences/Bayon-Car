import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { seedTestData } from './accounts.ts'
import { createApp } from './app.ts'
import { connect, ensureDatabase, migrate } from './db.ts'

// El modo prueba usa su propia base de datos: la de verdad ni se toca.
const test = process.env.MODO_PRUEBA === '1'
const db = connect(test ? await ensureDatabase('bayoncar_prueba') : undefined)
await migrate(db)
if (test) await seedTestData(db)

const storageLimit = Number(process.env.LIMITE_GB || 1) * 1024 ** 3
const app = createApp(db, { test, setupCode: process.env.CODIGO_INICIAL, storageLimit })
app.use('*', serveStatic({
  root: './dist',
  onFound: (path, c) => c.header('Cache-Control', /[\\/]assets[\\/]/.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache'),
}))
app.get('*', serveStatic({ path: './dist/index.html', onFound: (_path, c) => c.header('Cache-Control', 'no-cache') }))

const port = Number(process.env.PORT ?? 8080)
const server = serve({ fetch: app.fetch, port, hostname: process.env.HOST ?? '127.0.0.1' }, () => console.log(`BayonCar en el puerto ${port}${test ? ' (MODO PRUEBA)' : ''}`))

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, () => server.close(() => db.end().then(() => process.exit(0))))
