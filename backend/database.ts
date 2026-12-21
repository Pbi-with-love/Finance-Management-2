import { Pool } from 'pg'
import { checkQuery } from './app.ts'

function createPool(connectionString: string) {
  const url = new URL(connectionString)
  if (url.searchParams.get('sslmode') === 'require') {
    url.searchParams.set('sslmode', 'verify-full')
  }
  const pool = new Pool({
    connectionString: url.toString(),
    enableChannelBinding: url.searchParams.get('channel_binding') !== 'disable',
    max: 5,
    connectionTimeoutMillis: 30000,
    idleTimeoutMillis: 60000
  })
  pool.on('error', error => console.error('Idle PostgreSQL connection failed', error.code))
  return pool
}

let pool: Pool | undefined

function getPool() {
  if (!process.env.DATABASE_URL) throw new Error('Missing DATABASE_URL')
  return pool ??= createPool(process.env.DATABASE_URL)
}

export async function query(text: string, params?: unknown[]) {
  return getPool().query(text, params)
}

export function checkoutClient() {
  const pool = getPool()
  // The pending query reports disconnects. Avoid an uncaught client error while checked out.
  pool.once('connect', client => client.on('error', () => {}))
  return pool.connect()
}

export async function checkDatabase() {
  const { rows } = await query(checkQuery)
  const timestamp = rows[0]?.checked_at
  if (!(timestamp instanceof Date)) throw new Error('Expected a database timestamp')
  return timestamp
}

export async function closeDatabase() {
  await pool?.end()
}
