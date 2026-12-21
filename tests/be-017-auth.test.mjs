import assert from 'node:assert/strict'
import { test, before, after } from 'node:test'
import crypto from 'node:crypto'
import { once } from 'node:events'
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { migrate } from '../backend/migrate.ts'
import { createApp } from '../backend/app.ts'

const db = new PGlite({ extensions: { btree_gist } })
const password = ' ' + crypto.randomUUID() + ' '
const salt = crypto.randomBytes(16)
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 ** 2 }
const key = crypto.scryptSync(password, salt, 32, options)
const hash = ['scrypt', 32768, 8, 3, salt.toString('base64'), key.toString('base64')].join('$')
before(() => migrate({ query: (sql, params) => params ? db.query(sql, params) : db.exec(sql) }, 'backend/migrations'))
after(() => db.close())

async function setup(t, database = db) {
  const server = createApp(async () => new Date(), database).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const request = async (path, method = 'GET', cookie, body, site) => {
    const headers = { 'content-type': 'application/json' }
    if (cookie) headers.cookie = cookie
    if (site) headers['sec-fetch-site'] = site
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api' + path,
      { method, headers, body })
    assert.equal(response.headers.get('cache-control'), 'no-store')
    return response
  }
  const login = (username = 'admin', secret = password, site) =>
    request('/auth/login', 'POST', null, JSON.stringify({ username, password: secret }), site)
  return { request, login }
}

async function error(response, status, code, message) {
  assert.equal(response.status, status)
  assert.deepEqual(await response.json(), { error: { code, message } })
}

async function seed() {
  await db.exec('TRUNCATE users CASCADE')
  return (await db.query("INSERT INTO users(username,password_hash) VALUES ('admin',$1) RETURNING *", [hash])).rows[0]
}

test('migration enforces identity, defaults, required columns and cascading sessions', async () => {
  const user = await seed()
  assert.ok(user.created_at instanceof Date && user.updated_at instanceof Date)
  const columns = await db.query("SELECT is_nullable FROM information_schema.columns WHERE table_name IN ('users','sessions')")
  assert.deepEqual(columns.rows.map(c => c.is_nullable), Array(9).fill('NO'))
  for (const username of ['Admin', ' abc', 'ab', 'a'.repeat(65), 'admin']) {
    await assert.rejects(db.query('INSERT INTO users(username,password_hash) VALUES ($1,$2)', [username, hash]),
      { constraint: username === 'admin' ? 'users_username_key' : 'users_username_check' })
  }
  const insert = () => db.query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES ('test',$1,now())", [user.id])
  await insert()
  await assert.rejects(insert(), { code: '23505' })
  await db.exec('DELETE FROM users')
  assert.deepEqual((await db.query('SELECT * FROM sessions')).rows, [])
})

test('login normalizes username, preserves password, hashes independent tokens and expires by database time', async t => {
  const { id, username } = await seed()
  const { request, login } = await setup(t)
  assert.equal((await login('admin', password.trim())).status, 401)
  const response = await login(' Admin ', password, 'same-origin')
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { user: { id, username } })
  const header = response.headers.get('set-cookie')
  for (const attr of ['Path=/', 'Max-Age=2592000', 'HttpOnly', 'SameSite=Lax']) assert.ok(header.split('; ').includes(attr))
  assert.equal(header.includes('Secure'), process.env.NODE_ENV !== 'development')
  const cookie = header.split(';')[0]
  assert.match(cookie, /^fm_session=[\w-]{43}$/)
  const [row] = (await db.query('SELECT * FROM sessions')).rows
  assert.equal(row.token_hash, crypto.createHash('sha256').update(cookie.split('=')[1]).digest('hex'))
  assert.equal(row.expires_at - row.created_at, 7 * 86400000)
  assert.deepEqual(await (await request('/auth/me', 'GET', cookie)).json(), { user: { id, username } })
  assert.equal(+(await db.query('SELECT expires_at FROM sessions')).rows[0].expires_at, +row.expires_at)
  await error(await request('/missing', 'GET', cookie), 404, 'NOT_FOUND', 'Không tìm thấy')
  assert.equal((await request('/missing', 'POST', cookie, '{')).status, 400)
  await db.exec("UPDATE sessions SET expires_at = now() - interval '1 second'")
  await error(await request('/auth/me', 'GET', cookie), 401, 'SESSION_EXPIRED', 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')
  const previous = process.env.NODE_ENV
  process.env.NODE_ENV = 'development'
  try {
    const next = (await login()).headers.get('set-cookie')
    assert.ok(!next.includes('Secure') && !next.startsWith(cookie))
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = previous
  }
  assert.equal((await db.query('SELECT * FROM sessions')).rows.length, 1)
})

test('unknown, impossible and incorrect credentials each use one equivalent scrypt', async t => {
  await seed()
  const { login } = await setup(t)
  const spy = t.mock.method(crypto, 'scrypt')
  for (const name of ['admin', 'nobody', 'Đạt', 'nul\0name']) {
    spy.mock.resetCalls()
    await error(await login(name, 'wrong'), 401, 'INVALID_CREDENTIALS', 'Sai tên đăng nhập hoặc mật khẩu')
    assert.equal(spy.mock.callCount(), 1)
    const [, salt, length, params] = spy.mock.calls[0].arguments
    assert.equal(salt.length, 16)
    assert.equal(length, 32)
    assert.deepEqual(params, options)
  }
})

test('parallel attempts reserve slots, reset on success and expire from first failure', async t => {
  await seed()
  const { login } = await setup(t)
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const spy = t.mock.method(crypto, 'scrypt')
  const responses = await Promise.all(Array.from({ length: 20 }, () => login(' ADMIN ', 'wrong')))
  assert.equal(responses.filter(r => r.status === 401).length, 5)
  assert.equal(responses.filter(r => r.status === 429).length, 15)
  assert.equal(spy.mock.callCount(), 5)
  for (let i = 0; i < 5; i++) assert.equal((await login('unknown')).status, 401)
  assert.equal((await login('unknown')).status, 429)
  t.mock.timers.tick(899001)
  const blocked = await login()
  await error(blocked, 429, 'TOO_MANY_ATTEMPTS', 'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau.')
  assert.equal(blocked.headers.get('retry-after'), '1')
  t.mock.timers.tick(999)
  for (let i = 0; i < 4; i++) assert.equal((await login('admin', 'wrong')).status, 401)
  assert.equal((await login()).status, 200)
  assert.equal((await login()).status, 200)
})

test('session gate precedes parsing, cross-site guard precedes writes and logout is idempotent', async t => {
  await seed()
  const { request, login } = await setup(t)
  for (const method of ['GET', 'OPTIONS', 'POST', 'DELETE']) {
    await error(await request('/unknown', method, null, method === 'POST' ? '{' : undefined), 401, 'UNAUTHENTICATED', 'Vui lòng đăng nhập')
  }
  assert.equal((await request('/health')).status, 200)
  await error(await login('admin', password, 'same-site'), 403, 'CROSS_SITE', 'Yêu cầu bị từ chối')
  assert.deepEqual((await db.query('SELECT * FROM sessions')).rows, [])
  const cookie = (await login('admin', password, 'none')).headers.get('set-cookie').split(';')[0]
  assert.equal((await request('/auth/logout', 'POST', cookie, undefined, 'cross-site')).status, 403)
  assert.equal((await request('/auth/me', 'GET', cookie, undefined, 'cross-site')).status, 200)
  for (const value of [cookie, cookie, undefined]) {
    const response = await request('/auth/logout', 'POST', value)
    assert.equal(response.status, 204)
    assert.match(response.headers.get('set-cookie'), /^fm_session=;.*(1970|Max-Age=0)/)
    assert.equal((await request('/auth/me', 'GET', cookie)).status, 401)
  }
})

test('invalid input, parser and query failures never log secrets or allow access', async t => {
  const marker = crypto.randomUUID()
  const log = t.mock.method(console, 'error', () => {})
  const { request, login } = await setup(t, { async query() { throw Object.assign(new Error(marker), { code: 'XX000' }) } })
  for (const body of ['{"password":"' + marker + '"', '{}', JSON.stringify({ username: 'admin', password: 'a'.repeat(102401) })]) {
    await error(await request('/auth/login', 'POST', null, body), 400, 'INVALID_INPUT', 'Dữ liệu không hợp lệ')
  }
  for (const args of [[1, marker], ['admin', ''], ['', marker], ['a'.repeat(201), marker], ['admin', 'a'.repeat(201)]]) {
    assert.equal((await login(...args)).status, 400)
  }
  await error(await login('admin', marker), 500, 'INTERNAL', 'Lỗi máy chủ. Vui lòng thử lại.')
  assert.equal((await request('/unknown', 'GET', 'fm_session=' + marker)).status, 500)
  assert.ok(log.mock.calls.some(c => c.arguments[0] === 'XX000'))
  for (const call of log.mock.calls) {
    assert.equal(call.arguments.length, 1)
    assert.equal(typeof call.arguments[0], 'string')
    assert.ok(!call.arguments[0].includes(marker))
  }
})
