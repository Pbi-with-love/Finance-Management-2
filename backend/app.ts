import express from 'express'

export const checkQuery = 'SELECT clock_timestamp() AS checked_at'

export function createApp(checkDatabase: () => Promise<Date>) {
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
  app.use(express.static('dist/frontend'))
  return app
}
