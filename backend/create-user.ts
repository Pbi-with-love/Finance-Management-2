import { createInterface } from 'node:readline'
import type { Readable, Writable } from 'node:stream'
import { hashPassword, validUsername, type Database } from './auth.ts'
import { query, closeDatabase } from './database.ts'

export async function promptUser(input: Readable, output: Writable) {
  // Terminal mode disables OS echo. Keep readline's own echo off by omitting output.
  const reader = createInterface({ input, terminal: true, historySize: 0 })
  const lines = reader[Symbol.asyncIterator]()
  async function ask(prompt: string) {
    output.write(prompt)
    const line = await lines.next()
    output.write('\n')
    if (line.done) throw new Error('Input cancelled')
    return line.value
  }
  try {
    const username = (await ask('Username: ')).trim().toLowerCase()
    if (!validUsername.test(username)) throw new Error('Invalid username')
    const password = await ask('Password: ')
    const length = [...password].length
    if (length < 10 || length > 128) throw new Error('Password must contain 10 to 128 characters')
    if (password !== await ask('Repeat password: ')) throw new Error('Passwords do not match')
    return { username, password }
  } finally {
    reader.close()
  }
}

export async function saveUser(db: Database, username: string, password: string) {
  const { rows } = await db.query(`
    WITH saved AS (
      INSERT INTO users (username, password_hash) VALUES ($1, $2)
      ON CONFLICT (username) DO UPDATE
        SET password_hash = excluded.password_hash, updated_at = now()
      RETURNING id, xmax = 0 AS created
    ), revoked AS (
      DELETE FROM sessions WHERE user_id = (SELECT id FROM saved)
    )
    SELECT created FROM saved`, [username, await hashPassword(password)])
  return rows[0].created ? 'created' : 'updated'
}

export async function runCreateUser(db: Database, input: Readable, output: Writable) {
  let credentials
  try {
    credentials = await promptUser(input, output)
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Invalid input')
    return 1
  }
  try {
    const result = await saveUser(db, credentials.username, credentials.password)
    output.write(`User ${result}\n`)
    return 0
  } catch (error) {
    console.error((error as NodeJS.ErrnoException)?.code ?? 'INTERNAL')
    return 1
  }
}

if (import.meta.main) {
  if (!process.env.DATABASE_URL) {
    console.error('Missing DATABASE_URL')
    process.exitCode = 1
  } else if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.error('Requires a terminal')
    process.exitCode = 1
  } else {
    process.exitCode = await runCreateUser({ query }, process.stdin, process.stdout)
    await closeDatabase()
  }
}
