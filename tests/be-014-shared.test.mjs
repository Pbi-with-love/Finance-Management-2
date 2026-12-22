import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EventEmitter, once } from 'node:events'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import pg from 'pg'
import * as database from '../backend/database.ts'
import { createApp } from '../backend/app.ts'

test('database numbers preserve decimals and reject nonfinite or unsafe values', async () => {
  const { dbNumber } = await import('../backend/shared.ts')
  assert.equal(dbNumber('12.375'), 12.375)
  assert.equal(dbNumber('9007199254740991'), Number.MAX_SAFE_INTEGER)
  for (const value of ['Infinity', 'NaN', '9007199254740993', '-9007199254740993']) assert.throws(() => dbNumber(value))
})

test('one checkout per transaction, rollback on any failure, destroy after failed rollback', async () => {
  for (const failure of ['', 'BEGIN', 'run', 'COMMIT', 'ROLLBACK']) {
    const calls = []
    const original = new Error()
    const client = {
      async query(sql) {
        calls.push(sql)
        if (sql === failure) throw sql === 'ROLLBACK' ? new Error() : original
      },
      release(destroy) { calls.push(destroy ? 'destroy' : 'release') },
    }
    const result = database.transaction(async connection => {
      assert.equal(connection, client)
      calls.push('run')
      if (['run', 'ROLLBACK'].includes(failure)) throw original
      return 42
    }, async () => { calls.push('checkout'); return client })
    if (failure) await assert.rejects(result, error => error === original)
    else assert.equal(await result, 42)
    const expected = ['checkout', 'BEGIN']
    if (failure !== 'BEGIN') expected.push('run')
    if (!failure || failure === 'COMMIT') expected.push('COMMIT')
    if (failure) expected.push('ROLLBACK')
    assert.deepEqual(calls, [...expected, failure === 'ROLLBACK' ? 'destroy' : 'release'])
  }
})

test('client disconnect is handled and idle reuse never accumulates listeners', async t => {
  const previous = process.env.DATABASE_URL
  process.env.DATABASE_URL = 'postgres://localhost/mock'
  t.after(async () => {
    await database.closeDatabase()
    if (previous === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previous
  })
  const client = new EventEmitter()
  let pool
  t.mock.method(pg.Pool.prototype, 'connect', async function () {
    if (!pool) this.emit('connect', client)
    pool = this
    return client
  })
  for (let i = 0; i < 6; i++) {
    await database.checkoutClient()
    client.emit('error', new Error())
    assert.equal(client.listenerCount('error'), 1)
    assert.equal(pool.listenerCount('connect'), 1)
  }
})

async function listen(t, db) {
  const server = createApp(async () => new Date(), db).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  return 'http://127.0.0.1:' + server.address().port
}

test('login page works from a dot-folder', async t => {
  const cwd = process.cwd()
  const dir = mkdtempSync(join(tmpdir(), '.app-'))
  t.after(() => { process.chdir(cwd); rmSync(dir, { recursive: true }) })
  process.chdir(dir)
  mkdirSync('dist/frontend', { recursive: true })
  writeFileSync('dist/frontend/index.html', 'login page')
  const response = await fetch(await listen(t) + '/login')
  assert.equal(response.status, 200)
  assert.equal(await response.text(), 'login page')
})

test('start uses production', () => {
  assert.match(JSON.parse(readFileSync('package.json')).scripts.start, /^NODE_ENV=production /)
})

test('login database failure does not start the limiter window', async t => {
  let minute = 0
  const now = Date.now()
  t.mock.method(Date, 'now', () => now + minute * 60000)
  const base = await listen(t, { async query() {
    if (!minute) throw new Error()
    return { rows: [] }
  } })
  const login = async () => (await fetch(base + '/api/auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'wrong' }),
  })).status
  assert.equal(await login(), 500)
  minute = 10
  for (let i = 0; i < 5; i++) assert.equal(await login(), 401)
  minute = 16
  assert.equal(await login(), 429)
})

test('bad gzip and malformed route escapes give INVALID_INPUT', async t => {
  const base = await listen(t, { async query() { return { rows: [{}] } } })
  for (const response of [
    await fetch(base + '/api/auth/login', { method: 'POST', body: 'bad',
      headers: { 'content-type': 'application/json', 'content-encoding': 'gzip' } }),
    await fetch(base + '/api/customers/%', { method: 'PATCH', headers: { cookie: 'fm_session=test' } }),
  ]) {
    assert.equal(response.status, 400)
    assert.equal((await response.json()).error.code, 'INVALID_INPUT')
  }
})

test('unknown constraint logs only the code and returns INTERNAL', async t => {
  const log = t.mock.method(console, 'error', () => {})
  const base = await listen(t, { async query() { throw { code: '23505', constraint: 'unknown' } } })
  const response = await fetch(base + '/api/customers', { headers: { cookie: 'fm_session=test' } })
  assert.equal(response.status, 500)
  assert.equal((await response.json()).error.code, 'INTERNAL')
  assert.deepEqual(log.mock.calls.map(call => call.arguments), [['23505']])
})
