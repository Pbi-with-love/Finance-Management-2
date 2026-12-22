import express, { type ErrorRequestHandler } from 'express'
import { extname } from 'node:path'
import { auth, type Database } from './auth.ts'
import { constraints, fail, Refusal } from './shared.ts'
import { catalog } from './catalog.ts'
import { statements } from './statements.ts'
import { sales } from './sales.ts'
import { prices } from './prices.ts'
import type { transaction } from './database.ts'

export const checkQuery = 'SELECT clock_timestamp() AS checked_at'

export type AppDatabase = Database & { transaction: typeof transaction }
async function missing(): Promise<never> { throw new Error('Missing database') }
const unavailable: AppDatabase = { query: missing, transaction: missing }

export function createApp(checkDatabase: () => Promise<Date>, db = unavailable) {
  const app = express()
  app.get('/api/health', async (_req, res) => {
    res.set('Cache-Control', 'no-store')
    try {
      const checkedAt = await checkDatabase()
      res.json({ database: 'ok', checkedAt: checkedAt.toISOString() })
    } catch (error) {
      console.error('PostgreSQL check failed', (error as NodeJS.ErrnoException)?.code ?? 'unavailable')
      res.status(503).json({ database: 'unavailable' })
    }
  })
  const { login, logout, session } = auth(db)
  const json = express.json()
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    const site = req.get('Sec-Fetch-Site')
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
        site !== undefined && site !== 'same-origin' && site !== 'none') return fail(res, 'CROSS_SITE')
    next()
  })
  app.post('/api/auth/login', json, login)
  app.post('/api/auth/logout', logout)
  app.use('/api', session)
  const { getPrices, savePrices } = prices(db)
  app.put('/api/daily-prices', express.json({ limit: '1mb' }), savePrices)
  app.use('/api', json)

  // Add protected API routes here.
  app.use('/api/statements', statements(db))
  app.use('/api/sales', sales(db))
  app.get('/api/daily-prices', getPrices)
  for (const resource of ['customers', 'suppliers', 'seafood'] as const) {
    app.use('/api/' + resource, catalog(db, resource))
  }
  app.get('/api/auth/me', (_req, res) => res.json({ user: res.locals.user }))
  app.use('/api', (_req, res) => fail(res, 'NOT_FOUND'))
  const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof Refusal) return fail(res, error.code, error.message)
    if (error?.status >= 400 && error.status < 500) return fail(res, 'INVALID_INPUT')
    const code = constraints.get(error?.constraint)
    if (code) return fail(res, code)
    console.error(error?.code ?? 'INTERNAL')
    fail(res, 'INTERNAL')
  }
  app.use('/api', handleError)

  app.use(express.static('dist/frontend'))
  app.use((req, res, next) => {
    if (!['GET', 'HEAD'].includes(req.method) || extname(req.path) || !req.accepts('html')) return next()
    res.sendFile('index.html', { root: 'dist/frontend' }, error => {
      if (error) next('status' in error && error.status === 404 ? undefined : error)
    })
  })
  return app
}
