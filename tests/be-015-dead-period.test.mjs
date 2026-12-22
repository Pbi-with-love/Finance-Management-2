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
const customerId = crypto.randomUUID(), customer2 = crypto.randomUUID()
const supplierId = crypto.randomUUID(), supplier2 = crypto.randomUUID()
const seafoodId = crypto.randomUUID(), seafood2 = crypto.randomUUID()
const line = { supplierId, seafoodId, soldQuantity: 1, deadQuantity: 0, unitPrice: 1 }
const sale = { customerId, saleDate: '2026-12-05', note: null, items: [line] }
const transaction = run => database.transaction(run, async () => ({ query, release() {} }))
beforeEach(async () => {
  await db.exec('TRUNCATE sales, statements RESTART IDENTITY CASCADE')
})
let server, cookie
before(async () => {
  await migrate({ query: (sql, params) => params ? query(sql, params) : db.exec(sql) }, 'backend/migrations')
  await query("INSERT INTO users(username,password_hash) VALUES ('admin',$1)", [await hashPassword('test')])
  await query("INSERT INTO seafood(id,name,category,is_active) VALUES ($1,'Crab','CRAB',false),($2,'Other','OTHER',true)", [seafoodId, seafood2])
  await query("INSERT INTO customers(id,name,is_active) VALUES ($1,'Buyer',false),($2,'Buyer2',true)", [customerId, customer2])
  await query("INSERT INTO suppliers(id,name,is_active) VALUES ($1,'Seller',false),($2,'Seller2',true)", [supplierId, supplier2])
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
    assert.equal(result.error.code, code ?? { 400: 'INVALID_INPUT', 401: 'UNAUTHENTICATED',
      404: 'NOT_FOUND', 409: 'PERIOD_CLOSED' }[status])
    return result.error.message
  }
  return result.item ?? result.items
}

const post = (body, status = 201) => api('POST', '', body, status)
async function put(id, body, status) {
  const { updatedAt } = await api('GET', '/' + id)
  return api('PUT', '/' + id, { updatedAt, ...body }, status)
}

async function period(type, party, status = 'CLOSED', name = 'Đạt') {
  const { rows } = await query(`INSERT INTO statements
    (type, customer_id, supplier_id, party_name, start_date, end_date, total_amount, status, settled_at)
    VALUES ($1,$2,$3,$4,'2026-12-01','2026-12-05',1,$5,$6) RETURNING id`,
    [type, type === 'CUSTOMER' ? party : null, type === 'SUPPLIER' ? party : null,
      name, status, status === 'SETTLED' ? new Date() : null])
  return rows[0].id
}

const dead = { ...line, deadQuantity: 0.3 }
const input = { ...sale, items: [dead] }

for (const status of ['CLOSED', 'SETTLED']) {
  test('dead quantity on create checks supplier and both boundaries of ' + status, async () => {
    await period('SUPPLIER', supplierId, status)
    await post(sale)
    await post({ ...input, saleDate: '2026-12-06' })
    await post({ ...sale, items: [{ ...dead, supplierId: supplier2 }] })
    await post({ ...input, saleDate: '2026-12-01' }, 409)
    await post(input, 409)
    await period('SUPPLIER', supplier2, 'CANCELLED')
    await post({ ...sale, items: [{ ...dead, supplierId: supplier2 }] })
  })
}

test('customer refusal precedes first refused supplier and names use statement snapshots', async () => {
  await period('SUPPLIER', supplier2, 'SETTLED', 'Other')
  await period('SUPPLIER', supplierId)
  const both = { ...sale, items: [{ ...line, supplierId: supplier2 }, dead, { ...dead, supplierId: supplier2 }] }
  assert.equal(await post(both, 409), 'Ngày 05/12/2026 đã nằm trong bảng kê BK0002 (Đạt). Vui lòng chọn ngày thuộc kỳ sau của xưởng.')
  const saved = await post({ ...sale, customerId: customer2 })
  await period('CUSTOMER', customerId)
  const message = 'Ngày 05/12/2026 đã nằm trong bảng kê BK0003. Vui lòng chọn ngày thuộc kỳ sau.'
  assert.equal(await post(both, 409), message)
  assert.equal(await put(saved.id, both, 409), message)
})

test('PUT compares exact dead sums per supplier and seafood on the same day', async () => {
  const { id } = await post(input)
  await period('SUPPLIER', supplierId)
  await period('SUPPLIER', supplier2, 'SETTLED')
  await put(id, input)
  const split = [0.1,0.2].map(deadQuantity => ({ ...line, deadQuantity }))
  await put(id, { ...sale, items: split })
  await put(id, { ...sale, items: split.reverse() })
  const saved = await put(id, { ...sale, customerId: customer2, note: 'ok',
    items: [{ ...dead, soldQuantity: 2, unitPrice: 5 }] })
  for (const fields of [{ deadQuantity: 0.301 }, { seafoodId: seafood2 }, { supplierId: supplier2 }]) {
    await put(id, { ...sale, items: [{ ...dead, ...fields }] }, 409)
  }
  await put(id, { ...input, saleDate: '2026-12-04' }, 409)
  assert.deepEqual(await api('GET', '/' + id), saved)
  await put(id, { ...sale, items: [split[0]] })
  await put(id, sale)
  await put(id, { ...input, saleDate: '2026-12-06' })
})
