import { checkDatabase, closeDatabase } from './database.ts'

try {
  const checkedAt = await checkDatabase()
  console.log('PostgreSQL OK', checkedAt.toISOString())
} catch (error) {
  const code = (error as NodeJS.ErrnoException).code
  console.error('PostgreSQL check failed', process.env.DATABASE_URL ? code ?? 'unknown error' : 'Missing DATABASE_URL')
  process.exitCode = 1
} finally {
  await closeDatabase()
}
