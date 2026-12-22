process.env.TZ = 'Asia/Ho_Chi_Minh'
import assert from 'node:assert/strict'
import { test, before, beforeEach, after } from 'node:test'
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
const customerId = crypto.randomUUID()
const supplierId = crypto.randomUUID()
const seafoodId = crypto.randomUUID()
const line = { supplierId, seafoodId, soldQuantity: 1, deadQuantity: 0, unitPrice: 1 }
const sale = { customerId, saleDate: '2026-12-05', note: null, items: [line] }
const queries = []
const transaction = run => database.transaction(run, async () => ({
  query(sql, params) {
    queries.push(sql)
    return query(sql, params)
  },
  release() {},
}))
beforeEach(async () => {
  await db.exec('TRUNCATE sales, statements RESTART IDENTITY CASCADE')
  queries.length = 0
})
let server, cookie
before(async () => {
  await migrate({ query: (sql, params) => params ? query(sql, params) : db.exec(sql) }, 'backend/migrations')
  await query("INSERT INTO users(username,password_hash) VALUES ('admin',$1)", [await hashPassword('test')])
  await query("INSERT INTO seafood(id,name,category,is_active) VALUES ($1,'Crab','CRAB',false)", [seafoodId])
  await query("INSERT INTO customers(id,name,is_active) VALUES ($1,'Buyer',false)", [customerId])
  await query("INSERT INTO suppliers(id,name,is_active) VALUES ($1,'Seller',false)", [supplierId])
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

async function api(method, suffix, body, status = 200, code) {
  const response = await request('sales' + suffix, method, body, status !== 401)
  assert.equal(response.status, status)
  if (status === 204) return
  const result = await response.json()
  if (status >= 400) {
    assert.equal(result.error.code, code ?? 'INVALID_INPUT')
    return result.error.message
  }
  return result.item ?? result.items
}

const post = (body, status = 201) => api('POST', '', body, status)
const message = 'Phiếu đã được người khác sửa. Vui lòng tải lại.'

function assertConflictRollback() {
  assert.equal(queries[0], 'BEGIN')
  assert.match(queries[1], /pg_advisory_xact_lock/)
  assert.match(queries[2], /FROM sales/)
  assert.deepEqual(queries.slice(3), ['ROLLBACK'])
}

test('first save wins and its returned version allows another save', async () => {
  const { id, updatedAt } = await post(sale)
  const path = '/' + id
  const first = await api('PUT', path, { ...sale, updatedAt, note: 'first' })
  assert.ok(Date.parse(first.updatedAt) >= Date.parse(updatedAt) + 1)
  queries.length = 0
  assert.equal(await api('PUT', path, { ...sale, updatedAt, note: 'second' }, 409, 'SALE_CHANGED'), message)
  assertConflictRollback()
  assert.deepEqual(await api('GET', path), first)
  const next = await api('PUT', path, { ...sale, updatedAt: first.updatedAt, note: 'next' })
  assert.equal(next.note, 'next')
  assert.ok(next.updatedAt > first.updatedAt)
})

test('DELETE preserves a changed sale until given its current version', async () => {
  const { id, updatedAt } = await post(sale)
  const current = await api('PUT', '/' + id, { ...sale, updatedAt, note: 'changed' })
  queries.length = 0
  assert.equal(await api('DELETE', '/' + id + '?updatedAt=' + updatedAt, undefined, 409, 'SALE_CHANGED'), message)
  assertConflictRollback()
  assert.deepEqual(await api('GET', '/' + id), current)
  await api('DELETE', '/' + id + '?updatedAt=' + current.updatedAt, undefined, 204)
})

for (const method of ['PUT', 'DELETE']) {
  test(method + ' requires a real UTC timestamp with exactly three decimals', async () => {
    const saved = await post(sale)
    const path = '/' + saved.id
    for (const updatedAt of [undefined, '2026-01-01T10:00:00Z', '2026-01-01T10:00:00.123456Z',
      '2026-01-01T10:00:00.123+00:00', '2026-02-30T10:00:00.123Z', 'not a date']) {
      if (method === 'PUT') await api(method, path, { ...sale, updatedAt }, 400)
      else await api(method, path + (updatedAt ? '?updatedAt=' + encodeURIComponent(updatedAt) : ''), undefined, 400)
    }
    const newer = new Date(Date.parse(saved.updatedAt) + 1).toISOString()
    if (method === 'PUT') await api(method, path, { ...sale, updatedAt: newer }, 409, 'SALE_CHANGED')
    else {
      await api(method, path + '?updatedAt=' + newer, undefined, 409, 'SALE_CHANGED')
      await api(method, path + '?updatedAt=' + saved.updatedAt + '&extra=x', undefined, 400)
    }
    assert.deepEqual(await api('GET', path), saved)
  })
}

test('invalid input precedes conflict, which precedes period and foreign key checks', async () => {
  const { id, updatedAt } = await post(sale)
  const path = '/' + id
  const current = await api('PUT', path, { ...sale, updatedAt })
  await query(`INSERT INTO statements
    (type, customer_id, party_name, start_date, end_date, total_amount, status)
    VALUES ('CUSTOMER',$1,'Buyer','2026-12-01','2026-12-04',1,'CLOSED')`, [customerId])
  await api('PUT', path, { ...sale, updatedAt, items: [] }, 400)
  const closed = { ...sale, saleDate: '2026-12-02', items: [{ ...line, supplierId: crypto.randomUUID() }] }
  await api('PUT', path, { ...closed, updatedAt }, 409, 'SALE_CHANGED')
  await api('PUT', path, { ...closed, updatedAt: current.updatedAt }, 409, 'PERIOD_CLOSED')
  await api('PUT', path, { ...sale, updatedAt, customerId: crypto.randomUUID() }, 409, 'SALE_CHANGED')
})

test('a future timestamp with microseconds advances one visible millisecond', async () => {
  const { id } = await post(sale)
  await query("UPDATE sales SET updated_at='2099-01-01T00:00:00.123999Z' WHERE id=$1", [id])
  const path = '/' + id
  const { updatedAt } = await api('GET', path)
  assert.equal(updatedAt, '2099-01-01T00:00:00.123Z')
  const saved = await api('PUT', path, { ...sale, updatedAt })
  assert.equal(saved.updatedAt, '2099-01-01T00:00:00.124Z')
  await api('PUT', path, { ...sale, updatedAt }, 409, 'SALE_CHANGED')
})

test('POST still rejects updatedAt', async () => {
  await post({ ...sale, updatedAt: new Date().toISOString() }, 400)
})
