import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { PGlite } from '@electric-sql/pglite'

test('migration order, locking, rollback and retry', async t => {
  const { migrate } = await import('../backend/migrate.ts')
  const dir = await mkdtemp(join(tmpdir(), 'be-012-'))
  const db = new PGlite()
  t.after(() => rm(dir, { recursive: true }))
  t.after(() => db.close())
  let original
  const client = {
    async query(text, params) {
      try {
        return await (params ? db.query(text, params) : db.exec(text))
      } catch (error) {
        original = error
        throw error
      }
    }
  }
  const file = (name, sql) => writeFile(join(dir, name), sql)
  const run = () => migrate(client, dir)
  const history = async () => (await db.query('SELECT * FROM schema_migrations ORDER BY name')).rows
  const values = async () => (await db.query('SELECT n FROM events ORDER BY n')).rows.map(row => row.n)

  await file('002.sql', 'INSERT INTO events VALUES (2)')
  await file('ignore.txt', 'invalid')
  await file('001.sql', `CREATE TABLE events (n int);
    INSERT INTO events SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND granted`)
  assert.deepEqual(await run(), ['001.sql', '002.sql'])
  assert.deepEqual(await values(), [1, 2])
  const first = await history()
  assert.deepEqual(first.map(row => row.name), ['001.sql', '002.sql'])
  assert.ok(first.every(row => row.applied_at instanceof Date))
  assert.deepEqual(await run(), [])
  assert.deepEqual(await history(), first)
  await file('003.sql', 'INSERT INTO events VALUES (3)')
  assert.deepEqual(await run(), ['003.sql'])

  await file('004.sql', 'INSERT INTO events VALUES (4)')
  await file('005.sql', 'INSERT INTO events VALUES (5); SELECT 1/0')
  await file('006.sql', 'INSERT INTO events VALUES (6)')
  await assert.rejects(run(), error => error === original && error.code === '22012')
  assert.deepEqual(await values(), [1, 2, 3, 4])
  assert.deepEqual((await history()).map(row => row.name), ['001.sql', '002.sql', '003.sql', '004.sql'])
  await file('005.sql', 'INSERT INTO events VALUES (5)')
  assert.deepEqual(await run(), ['005.sql', '006.sql'])
  assert.deepEqual(await values(), [1, 2, 3, 4, 5, 6])
})

const marker = 'privateMarker012'
const unreachable = `postgresql://u:${marker}@127.0.0.1:1/x`
function node(args, env) {
  const result = spawnSync(process.execPath, args, { env, encoding: 'utf8', timeout: 10000 })
  assert.ifError(result.error)
  return { status: result.status, output: (result.stdout + result.stderr).trim() }
}

test('import has no database or script side effects', () => {
  assert.deepEqual(node(['--eval', "import './backend/migrate.ts'"], { DATABASE_URL: marker }),
    { status: 0, output: '' })
})

for (const [env, output] of [
  [{}, 'Missing DATABASE_URL'],
  [{ DATABASE_URL: marker }, 'ERR_INVALID_URL'],
  [{ DATABASE_URL: unreachable }, 'ECONNREFUSED']
]) {
  test(`script reports only ${output}`, () => {
    assert.deepEqual(node(['backend/migrate.ts'], env), { status: 1, output })
  })
}

test('script prints applied files, empty result or sanitized SQL failure', async () => {
  const { readdir } = await import('node:fs/promises')
  const names = (await readdir('backend/migrations')).filter(name => name.endsWith('.sql')).sort()
  // Replace only the pool checkout in the child process. No network or env files.
  function run(mode) {
    const preload = `
      import { Pool } from '${import.meta.resolve('pg')}'
      Pool.prototype.connect = async () => ({
        async query(sql) {
          if (sql.includes('CREATE EXTENSION') && '${mode}' === 'fail')
            throw Object.assign(new Error('${marker}'), { code: '42501' })
          return { rows: '${mode}' === 'done' ? ${JSON.stringify(names.map(name => ({ name })))} : [] }
        },
        release() {}
      })
    `
    return node(['--import', 'data:text/javascript,' + encodeURIComponent(preload), 'backend/migrate.ts'],
      { DATABASE_URL: unreachable })
  }
  assert.deepEqual(run('new'), { status: 0, output: names.join('\n') })
  const done = run('done')
  assert.equal(done.status, 0)
  assert.match(done.output, /nothing to apply/i)
  const failed = run('fail')
  assert.equal(failed.status, 1)
  assert.match(failed.output, /^001_init\.sql[: ]+42501$/)
})
