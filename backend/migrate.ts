import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { PoolClient } from 'pg'

const migrationLock = 12001

export async function migrate(client: Pick<PoolClient, 'query'>, dir: string, onFile?: (name: string) => void) {
  const files = (await readdir(dir)).filter(name => name.endsWith('.sql')).sort()
  const applied: string[] = []
  for (const name of files) {
    onFile?.(name)
    await client.query('BEGIN')
    try {
      await client.query('SELECT pg_advisory_xact_lock($1)', [migrationLock])
      await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
        name text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`)
      const { rows } = await client.query('SELECT name FROM schema_migrations WHERE name = $1', [name])
      if (!rows.length) {
        await client.query(await readFile(join(dir, name), 'utf8'))
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name])
        applied.push(name)
      }
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {}) // Preserve the original failure.
      throw error
    }
  }
  return applied
}

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('Missing DATABASE_URL')
    process.exitCode = 1
    return
  }

  let file = ''
  try {
    const { checkoutClient, closeDatabase } = await import('./database.ts')
    let client: PoolClient | undefined
    try {
      client = await checkoutClient()
      const applied = await migrate(client, join(import.meta.dirname, 'migrations'), name => { file = name })
      file = ''
      console.log(applied.join('\n') || 'Nothing to apply')
    } finally {
      client?.release()
      await closeDatabase()
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code
    const safeCode = code && /^[A-Z0-9_]+$/.test(code) ? code : 'UNKNOWN'
    console.error([file, safeCode].filter(Boolean).join(' '))
    process.exitCode = 1
  }
}

if (import.meta.main) await main()
