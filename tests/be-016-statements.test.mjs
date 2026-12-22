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

const queries = []
const transaction = run => database.transaction(run, async () => ({
  query(sql, params) {
    queries.push([sql, params])
    return query(sql, params)
  },
  release() {},
}))
const customerId = crypto.randomUUID(), supplierId = crypto.randomUUID(), seafoodId = crypto.randomUUID()
const other = crypto.randomUUID(), second = crypto.randomUUID()
const day = '2026-11-06', end = '2026-12-06'
const line = { supplierId, seafoodId, soldQuantity: 0.5, deadQuantity: 0, unitPrice: 1 }
const sale = { customerId, saleDate: day, note: null, items: [line] }
const customer = { type: 'CUSTOMER', partyId: customerId, startDate: day, endDate: end, expectedTotal: 1 }
const price = { seafoodId, unitPrice: 1 }
const supplier = { ...customer, type: 'SUPPLIER', partyId: supplierId, deadPrices: [price] }
const path = 'statements'

beforeEach(async () => {
  await db.exec('TRUNCATE customers, suppliers, seafood, sales, sale_items, statements, statement_items RESTART IDENTITY CASCADE')
  await query("INSERT INTO customers(id,name,is_active) VALUES ($1,'Buyer',false),($2,'Other',true)", [customerId, other])
  await query("INSERT INTO suppliers(id,name) VALUES ($1,'Supplier'),($2,'Second')", [supplierId, second])
  await query("INSERT INTO seafood(id,name,category) VALUES ($1,'Crab','CRAB')", [seafoodId])
})

async function api(url, method = 'GET', body, status = 200, code) {
  queries.length = 0
  const response = await request(url, method, body, status !== 401)
  assert.equal(response.status, status, method + ' ' + url)
  if (code) {
    const { error } = await response.json()
    assert.equal(error.code, code)
    return error.message
  }
  if (status !== 204) return response.json()
}
const sell = async data => (await api('sales', 'POST', data, 201)).item
const close = async data => (await api(path, 'POST', data, 201)).item
const conflict = (data, code) => api(path, 'POST', data, 409, code)
const read = async id => (await api(path + '/' + id)).item
const change = async (id, action) => (await api(path + '/' + id + '/' + action, 'POST')).item
const locked = async id => (await api('sales/' + id)).item.isLocked
function assertLock() {
  assert.deepEqual(queries.slice(0, 2), [['BEGIN', undefined], ['SELECT pg_advisory_xact_lock($1)', [12002]]])
  assert.equal(queries.at(-1)[0], 'COMMIT')
}
async function assertEmpty() {
  for (const table of ['statements', 'statement_items'])
    assert.equal((await query('SELECT * FROM ' + table)).rows.length, 0)
}

test('all routes require a session, malformed and unknown ids give 404', async () => {
  assert.deepEqual(await api(path), { items: [] })
  await api(path, 'GET', undefined, 401, 'UNAUTHENTICATED')
  await api(path, 'POST', customer, 401, 'UNAUTHENTICATED')
  for (const suffix of ['', '/settle', '/cancel']) {
    const method = suffix ? 'POST' : 'GET'
    await api('statements/bad' + suffix, method, undefined, 401, 'UNAUTHENTICATED')
    for (const id of ['bad', crypto.randomUUID()])
      await api('statements/' + id + suffix, method, undefined, 404, 'NOT_FOUND')
  }
})

test('strict type, dates, party, safe totals and distinct positive dead prices', async () => {
  const unsafe = [null, 1.5, '1', -1, Number.MAX_SAFE_INTEGER + 1]
  for (const patch of [{ type: 'unknown' }, { partyId: supplierId }, { partyId: other + 'x' },
    { partyId: crypto.randomUUID() }, { startDate: '2027-01-01' }, { endDate: '2026-11-31' },
    { totalAmount: 1 }, { items: [] }, { deadPrices: [] },
    ...[undefined, ...unsafe].map(expectedTotal => ({ expectedTotal }))])
    await api(path, 'POST', { ...customer, ...patch }, 400, 'INVALID_INPUT')
  for (const deadPrices of [undefined, [price, { ...price, seafoodId: seafoodId.toUpperCase() }],
    [{ ...price, extra: true }], ...[0, ...unsafe].map(unitPrice => [{ seafoodId, unitPrice }])])
    await api(path, 'POST', { ...supplier, deadPrices }, 400, 'INVALID_INPUT')
  await assertEmpty()
})

test('customer snapshots include both boundaries, ordered by day, sale and position with exact line rounding', async () => {
  const last = await sell({ ...sale, saleDate: end, items: [{ ...line, soldQuantity: 1.005, unitPrice: 1000 }] })
  const first = await sell({ ...sale, items: [line, { ...line, deadQuantity: 0.5 }, { ...line, unitPrice: 0 }] })
  const next = await sell(sale)
  await sell({ ...sale, customerId: other })
  await sell({ ...sale, saleDate: '2026-12-07' })
  const item = await close({ ...customer, expectedTotal: 1007 })
  assertLock()
  assert.deepEqual(item, {
    id: item.id, code: 'BK0001', type: 'CUSTOMER', customerId, supplierId: null, partyName: 'Buyer',
    startDate: day, endDate: end, totalAmount: 1007, status: 'CLOSED', settledAt: null,
    ...Object.fromEntries(['createdAt', 'closedAt', 'updatedAt'].map(k => [k, new Date(item[k]).toISOString()])),
  })
  await query("UPDATE customers SET name='New' WHERE id=$1", [customerId])
  await query("UPDATE seafood SET name='Fish'")
  const detail = await read(item.id)
  assert.deepEqual(detail, { ...item, items: [first, next, last].flatMap(s => s.items).map((i, index) => ({
    id: detail.items[index].id, saleItemId: i.id, transactionDate: index === 4 ? end : day,
    seafoodName: 'Crab', quantity: i.soldQuantity, deadQuantity: i.deadQuantity, unitPrice: i.unitPrice,
    amount: [1, 0, 0, 1, 1005][index],
  })) })
})

test('supplier collects only its dead quantities across buyers and shares locks with customer', async () => {
  const dead = { ...line, deadQuantity: 0.5, unitPrice: 77 }
  const a = await sell({ ...sale, items: [dead, { ...dead, supplierId: second }, line] })
  const b = await sell({ ...sale, customerId: other, items: [dead] })
  await sell({ ...sale, saleDate: '2026-11-05', items: [dead] })
  const c = await close(customer)
  const s = await close({ ...supplier, expectedTotal: 2, deadPrices: [price, { ...price, seafoodId: crypto.randomUUID() }] })
  assert.equal(s.totalAmount, 2)
  assert.equal(s.partyName, 'Supplier')
  const detail = await read(s.id)
  assert.deepEqual(detail.items, [a, b].map((row, i) => ({
    id: detail.items[i].id, saleItemId: row.items[0].id, transactionDate: day, seafoodName: 'Crab',
    quantity: 0.5, deadQuantity: 0, unitPrice: 1, amount: 1,
  })))
  await change(c.id, 'cancel')
  assertLock()
  assert.equal(await locked(a.id), true)
  assert.equal((await query('SELECT * FROM statement_items WHERE statement_id=$1 AND released_at IS NULL', [c.id])).rows.length, 0)
  await change(s.id, 'cancel')
  assert.equal(await locked(a.id), false)
  await api('sales/' + b.id + '?updatedAt=' + b.updatedAt, 'DELETE', undefined, 204)
  assert.deepEqual((await read(s.id)).items.find(i => !i.saleItemId), { ...detail.items[1], saleItemId: null })
  await close(customer)
})

test('empty before missing price before stale total, including numeric beyond bigint', async () => {
  const missing = { ...supplier, deadPrices: [] }
  await sell(sale)
  assert.equal(await conflict(missing, 'STATEMENT_EMPTY'), 'Không có giao dịch chưa chốt trong khoảng thời gian đã chọn')
  await sell({ ...sale, items: [{ ...line, soldQuantity: 2000, deadQuantity: 2000 }] })
  assert.equal(await conflict(missing, 'DEAD_PRICE_MISSING'), 'Chưa nhập đủ giá cua chết')
  await conflict({ ...supplier, deadPrices: [{ seafoodId, unitPrice: Number.MAX_SAFE_INTEGER }] }, 'STATEMENT_CHANGED')
  await assertEmpty()
})

test('stale sale edit saves nothing, new zero total closes and protects sales', async () => {
  const row = await sell(sale)
  await api('sales/' + row.id, 'PUT', { ...sale, updatedAt: row.updatedAt, items: [{ ...line, deadQuantity: 0.5 }] })
  assert.equal(await conflict(customer, 'STATEMENT_CHANGED'),
    'Phiếu bán trong kỳ đã thay đổi. Vui lòng tải lại và kiểm tra trước khi chốt.')
  await assertEmpty()
  assert.equal((await close({ ...customer, expectedTotal: 0 })).totalAmount, 0)
  assert.equal(await locked(row.id), true)
  await api('sales/' + row.id, 'PUT', sale, 409, 'SALE_LOCKED')
  await api('sales/' + row.id, 'DELETE', undefined, 409, 'SALE_LOCKED')
  await api('sales', 'POST', sale, 409, 'PERIOD_CLOSED')
})

test('adjacent periods and other buyers allowed, earliest inclusive overlap wins even when settled', async () => {
  const later = '2026-12-07'
  await sell({ ...sale, saleDate: later })
  await sell(sale)
  await sell({ ...sale, customerId: other })
  await close({ ...customer, startDate: later, endDate: later })
  const early = await close(customer)
  await change(early.id, 'settle')
  await close({ ...customer, partyId: other })
  assert.equal(await conflict({ ...customer, startDate: end, endDate: later }, 'PERIOD_OVERLAP'),
    'Kỳ bảng kê trùng với BK0002 (06/11/2026 – 06/12/2026)')
  await conflict({ ...customer, startDate: '2026-11-07', expectedTotal: 0 }, 'PERIOD_OVERLAP')
  assert.equal((await api(path)).items.length, 3)
})

test('settled and cancelled statements are final, history includes all summaries newest first', async () => {
  const row = await sell({ ...sale, items: [{ ...line, soldQuantity: 1, deadQuantity: 0.5 }] })
  const first = await close(customer)
  const cancelled = await change(first.id, 'cancel')
  assert.equal(cancelled.status, 'CANCELLED')
  const reopened = await close(customer)
  const settled = await change(reopened.id, 'settle')
  assertLock()
  assert.equal(settled.status, 'SETTLED')
  assert.ok(settled.settledAt && settled.updatedAt > reopened.updatedAt)
  assert.equal(await locked(row.id), true)
  for (const item of [settled, cancelled]) {
    const before = await read(item.id)
    for (const action of ['settle', 'cancel']) {
      const message = await api('statements/' + item.id + '/' + action, 'POST', undefined, 409, 'STATEMENT_NOT_CLOSED')
      assert.equal(message, 'Chỉ có thể ' + (action === 'settle' ? 'thanh toán' : 'hủy chốt') + ' bảng kê đang ở trạng thái Đã chốt')
    }
    assert.deepEqual(await read(item.id), before)
  }
  await query('ALTER TABLE statements ALTER COLUMN statement_no RESTART WITH 10000')
  const active = await close(supplier)
  assert.equal(active.code, 'BK10000')
  assert.deepEqual(await api(path), { items: [active, settled, cancelled] })
  await query("UPDATE statements SET closed_at='2025-01-01' WHERE id <> $1", [first.id])
  assert.deepEqual((await api(path)).items.map(i => i.id), [first.id, active.id, settled.id])
})

test('database overlap constraint has a safe fallback', async () => {
  const app = createApp(async () => new Date(), { query, transaction: async () => {
    throw { constraint: 'statements_no_overlap' }
  } }).listen(0, '127.0.0.1')
  await once(app, 'listening')
  try {
    const response = await fetch('http://127.0.0.1:' + app.address().port + '/api/statements', {
      method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(customer),
    })
    assert.equal(response.status, 409)
    assert.deepEqual(await response.json(), { error: {
      code: 'PERIOD_OVERLAP', message: 'Kỳ bảng kê trùng với bảng kê khác của đối tác này',
    } })
  } finally { app.close() }
})
