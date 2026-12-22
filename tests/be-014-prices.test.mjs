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
  await query("INSERT INTO seafood(id,name,category) VALUES ($1,'Crab','CRAB')", [key.seafoodId])
  await query("INSERT INTO customers(id,name) VALUES ($1,'Buyer')", [special.customerId])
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


const path = 'daily-prices'
const put = (upserts, removals = [], status) => api(path, 'PUT', { upserts, removals }, status)
const get = (from, to = from) => api(path + '?from=' + from + '&to=' + to, 'GET')
const day = '2026-02-28'
const key = { priceDate: day, seafoodId: crypto.randomUUID(), customerId: null }
const special = { ...key, customerId: crypto.randomUUID() }
const price = { ...key, unitPrice: 0 }


test('session precedes parsing, only price PUT accepts 1 MB', async () => {
  const big = { name: ' '.repeat(105000) + 'x' }
  await api(path, 'GET', undefined, 401)
  await api(path, 'PUT', { data: 'x'.repeat(1100000) }, 401)
  await api('suppliers', 'POST', big, 400)
  const data = { upserts: [price], removals: [] }
  const exact = JSON.stringify(data).padEnd(1024 ** 2)
  for (const body of [exact, exact + ' ']) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path,
      { method: 'PUT', headers: { cookie, 'content-type': 'application/json' }, body })
    assert.equal(response.status, body === exact ? 200 : 400)
    await response.text()
  }
})

test('date bounds required once each and validated', async () => {
  for (const query of ['', 'from=' + day, 'to=' + day, 'from=2026-02-30&to=2027-01-01',
    'from=1999-12-31&to=' + day, 'from=2026-03-01&to=' + day, 'from=' + day + '&to=' + day + '&to=' + day]) {
    await api(path + '?' + query, 'GET', undefined, 400)
  }
})

test('general and customer prices stay distinct with inclusive ordered dates and updated timestamps', async () => {
  await db.exec('TRUNCATE daily_prices')
  const later = { ...price, priceDate: '2026-03-01', unitPrice: Number.MAX_SAFE_INTEGER }
  const saved = (await put([later, price, { ...special, unitPrice: 10 }])).items
  const general = saved.find(row => row.priceDate === day && row.customerId === null)
  assert.deepEqual(general, { ...price, updatedAt: new Date(general.updatedAt).toISOString() })
  const created = async () => (await query('SELECT created_at FROM daily_prices WHERE customer_id IS NULL AND price_date=$1', [day])).rows[0].created_at
  const original = await created()
  const changed = (await put([{ ...price, unitPrice: 5 }])).items[0]
  assert.ok(changed.updatedAt > general.updatedAt)
  assert.deepEqual(await created(), original)
  const { items } = await get(day, later.priceDate)
  assert.deepEqual(items.map(row => row.priceDate), [day, day, later.priceDate])
  assert.equal(items[2].unitPrice, later.unitPrice)
  assert.equal(items.find(row => row.customerId === special.customerId).unitPrice, 10)
  assert.deepEqual(items.find(row => !row.customerId), { ...changed, unitPrice: 5 })
  assert.deepEqual(await put([], [key]), { items: [] })
  await put([], [key])
  assert.deepEqual((await get(day)).items.map(row => row.customerId), [special.customerId])
})

test('foreign key failures roll back removals and valid writes', async () => {
  await db.exec('TRUNCATE daily_prices')
  const saved = await put([price])
  for (const field of ['customerId', 'seafoodId']) {
    await put([{ ...special, unitPrice: 3 }, { ...price, [field]: crypto.randomUUID() }], [key], 400)
    assert.deepEqual(await get(day), saved)
  }
})

test('strict lists and rows, safe nonnegative prices and unique keys', async () => {
  for (const unitPrice of [-1, 1.5, '1000', null, 9007199254740993]) await put([{ ...key, unitPrice }], [], 400)
  for (const data of [{ upserts: [price] }, { removals: [key] }, { upserts: [price], removals: [], typo: 1 }])
    await api(path, 'PUT', data, 400)
  for (const row of [{ customerId: undefined }, { priceDate: '2026-02-30' }, { priceDate: '1999-12-31' }, { extra: true }])
    await put([{ ...price, ...row }], [], 400)
  await put([], [], 400)
  await put([], [price], 400)
  await put([price, price], [], 400)
  const upper = { ...special, customerId: special.customerId.toUpperCase(), seafoodId: key.seafoodId.toUpperCase() }
  await put([], [special, upper], 400)
  await put([{ ...special, unitPrice: 2 }], [upper], 400)
})

test('unsafe stored prices are internal errors', async () => {
  await put([price])
  await db.exec('UPDATE daily_prices SET unit_price=9007199254740993')
  await api(path + '?from=' + day + '&to=' + day, 'GET', undefined, 500)
})

test('5000 distinct rows fit, 5001 across both lists rejected', async () => {
  const rows = Array.from({ length: 5000 }, (_, i) =>
    ({ ...price, priceDate: new Date(Date.UTC(2000, 0, i + 1)).toISOString().slice(0, 10) }))
  await put(rows, [key], 400)
  assert.equal((await put(rows)).items.length, 5000)
  assert.equal((await get('2000-01-01', rows.at(-1).priceDate)).items.length, 5000)
})
