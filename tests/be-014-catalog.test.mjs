process.env.TZ = 'Asia/Ho_Chi_Minh'
import assert from 'node:assert/strict'
import { test, before, after } from 'node:test'
import { once } from 'node:events'
import pg from 'pg'
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { migrate } from '../backend/migrate.ts'
import { createApp } from '../backend/app.ts'
import { hashPassword } from '../backend/auth.ts'
import * as database from '../backend/database.ts'

const parsers = Object.fromEntries([20, 1082, 1184, 1700].map(id => [id, pg.types.getTypeParser(id)]))
const db = new PGlite({ extensions: { btree_gist }, parsers })
const query = db.query.bind(db)
const transaction = run => database.transaction(run, async () => ({ query, release() {} }))
let server, cookie
before(async () => {
  await migrate({ query: (sql, params) => params ? query(sql, params) : db.exec(sql) }, 'backend/migrations')
  await query("INSERT INTO users(username,password_hash) VALUES ('admin',$1)", [await hashPassword('test')])
  server = createApp(async () => new Date(), { query, transaction }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const login = await request('auth/login', 'POST', { username: 'admin', password: 'test' }, false)
  assert.equal(login.status, 200)
  cookie = login.headers.get('set-cookie').split(';')[0]
})
after(async () => {
  server?.close()
  await db.close()
})

function request(path, method, data, authenticated = true) {
  const headers = { 'content-type': 'application/json' }
  if (authenticated) headers.cookie = cookie
  return fetch('http://127.0.0.1:' + server.address().port + '/api/' + path,
    { method, headers, body: JSON.stringify(data) })
}

async function api(path, method, data, status = 200) {
  const response = await request(path, method, data, status !== 401)
  assert.equal(response.status, status)
  const result = await response.json()
  if (status >= 400) assert.equal(result.error.code, {
    400: 'INVALID_INPUT', 401: 'UNAUTHENTICATED', 404: 'NOT_FOUND', 409: 'NAME_TAKEN', 500: 'INTERNAL',
  }[status])
  return result
}


for (const path of ['suppliers', 'customers', 'seafood']) {
  const extra = path === 'seafood' ? { category: 'CRAB' } : {}
  const body = name => ({ name, ...extra })
  test(path + ' requires session', async () => {
    await api(path, 'GET', undefined, 401)
    await api(path, 'POST', {}, 401)
    await api(path + '/abc', 'PATCH', {}, 401)
  })

  test(path + ' normalizes, preserves fields, orders inactive rows and enforces uniqueness', async () => {
    const { item } = await api(path, 'POST', body('  Đạt '.normalize('NFD')), 201)
    const url = path + '/' + item.id
    assert.deepEqual(item, {
      id: item.id, name: 'Đạt', isActive: true, ...extra,
      ...(path === 'customers' ? { defaultSupplierId: null } : {}),
      createdAt: new Date(item.createdAt).toISOString(), updatedAt: item.createdAt,
    })
    const other = (await api(path, 'POST', body('Other'), 201)).item
    for (const name of [' đạt ', 'Đạt'.normalize('NFD')]) {
      const conflict = await api(path, 'POST', body(name), 409)
      assert.equal(conflict.error.message, 'Tên đã tồn tại')
      await api(path + '/' + other.id, 'PATCH', { name }, 409)
    }
    const changed = (await api(url, 'PATCH', { name: ' ĐẠT ', isActive: false })).item
    assert.ok(changed.updatedAt > item.updatedAt)
    assert.deepEqual(changed, { ...item, name: 'ĐẠT', isActive: false, updatedAt: changed.updatedAt })
    assert.deepEqual(await api(path, 'GET'), { items: [changed, other] })
    if (path === 'seafood') {
      const updated = (await api(url, 'PATCH', { category: 'SHRIMP' })).item
      assert.deepEqual(updated, { ...changed, category: 'SHRIMP', updatedAt: updated.updatedAt })
    }
  })

  test(path + ' validates names, ids and strict fields', async () => {
    for (const id of ['abc', crypto.randomUUID()]) await api(path + '/' + id, 'PATCH', { name: 'ok' }, 404)
    const { item } = await api(path, 'POST', body('a'.repeat(120)), 201)
    const patch = data => api(path + '/' + item.id, 'PATCH', data, 400)
    for (const name of ['', '  ', 'b'.repeat(121), 'a\0b', '\nx', 'a\u007f', null, 123]) {
      await api(path, 'POST', body(name), 400)
      await patch({ name })
    }
    await api(path, 'POST', { ...body('bad'), isActive: false }, 400)
    for (const data of [{}, { isActive: 1 }, { name: 'ok', typo: true }, { category: 'BAD' }]) await patch(data)
    if (path === 'seafood') await api(path, 'POST', { name: 'missing category' }, 400)
  })
}

test('customers accept an inactive supplier, preserve or clear it and reject unknown references', async () => {
  const supplier = (await api('suppliers', 'POST', { name: 'Inactive' }, 201)).item
  await api('suppliers/' + supplier.id, 'PATCH', { isActive: false })
  const data = { name: 'Buyer', defaultSupplierId: crypto.randomUUID() }
  await api('customers', 'POST', data, 400)
  const { item } = await api('customers', 'POST', { ...data, defaultSupplierId: supplier.id }, 201)
  const url = 'customers/' + item.id
  assert.equal(item.defaultSupplierId, supplier.id)
  await api(url, 'PATCH', data, 400)
  assert.equal((await api(url, 'PATCH', { isActive: false })).item.defaultSupplierId, supplier.id)
  assert.equal((await api(url, 'PATCH', { defaultSupplierId: null })).item.defaultSupplierId, null)
})
