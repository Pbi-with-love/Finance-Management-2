import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { Readable, PassThrough } from 'node:stream'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { migrate } from '../backend/migrate.ts'

const password = randomUUID()
test('import is inert and CLI refuses missing configuration or non-terminal input', () => {
  const run = (args, env = {}) => spawnSync(process.execPath, args, { env, input: '', encoding: 'utf8' })
  const imported = run(['-e', "import('./backend/create-user.ts')"])
  assert.equal(imported.status, 0)
  assert.equal(imported.stderr + imported.stdout, '')
  const args = ['backend/create-user.ts']
  const missing = run(args)
  assert.equal(missing.status, 1)
  assert.equal(missing.stderr.trim(), 'Missing DATABASE_URL')
  const piped = run(args, { DATABASE_URL: 'postgres://127.0.0.1:1/test' })
  assert.equal(piped.status, 1)
  assert.match(piped.stderr, /terminal/i)
})

test('prompt hides both passwords and validates username, length and confirmation', async () => {
  const { promptUser } = await import('../backend/create-user.ts')
  const prompt = async (name, first, second = first) => {
    const output = new PassThrough()
    let text = ''
    output.on('data', chunk => { text += chunk })
    const result = await promptUser(Readable.from([name + '\n' + first + '\n' + second + '\n']), output)
    assert.ok(text.length && !text.includes(first))
    return result
  }
  assert.deepEqual(await prompt(' Admin ', password), { username: 'admin', password })
  await assert.rejects(prompt('bad name', password))
  await assert.rejects(prompt('admin', password, 'different'))
  await assert.rejects(prompt('admin', password.slice(0, 9)))
  await assert.rejects(prompt('admin', password.repeat(4)))
})

test('one statement per save, salted hashes and selective session revocation', async t => {
  const { saveUser } = await import('../backend/create-user.ts')
  const db = new PGlite({ extensions: { btree_gist } })
  t.after(() => db.close())
  await migrate({ query: (sql, params) => params ? db.query(sql, params) : db.exec(sql) }, 'backend/migrations')
  const query = t.mock.fn((sql, params) => db.query(sql, params))
  for (const username of ['admin', 'other']) assert.equal(await saveUser({ query }, username, password), 'created')
  await db.exec("INSERT INTO sessions(token_hash,user_id,expires_at) SELECT username,id,now() FROM users")
  const rows = (await db.query('SELECT * FROM users ORDER BY username')).rows
  assert.notEqual(rows[0].password_hash, rows[1].password_hash)
  for (const row of rows) {
    assert.match(row.password_hash, /^scrypt\$32768\$8\$3\$.{24}\$.{44}$/)
    assert.ok(!row.password_hash.includes(password))
  }
  assert.equal(await saveUser({ query }, 'admin', randomUUID()), 'updated')
  assert.equal(query.mock.callCount(), 3)
  assert.notEqual((await db.query("SELECT password_hash FROM users WHERE username='admin'")).rows[0].password_hash, rows[0].password_hash)
  assert.deepEqual((await db.query('SELECT token_hash FROM sessions')).rows, [{ token_hash: 'other' }])
})

test('database failure reports only its code', async t => {
  const { runCreateUser } = await import('../backend/create-user.ts')
  const log = t.mock.method(console, 'error', () => {})
  const db = { async query() { throw Object.assign(new Error(password), { code: '08006' }) } }
  assert.equal(await runCreateUser(db, Readable.from(['admin\n' + password + '\n' + password + '\n']), new PassThrough()), 1)
  assert.deepEqual(log.mock.calls.map(c => c.arguments), [['08006']])
})
