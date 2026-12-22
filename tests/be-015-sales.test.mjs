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
const queries = []
const transaction = run => database.transaction(run, async () => ({
  query(sql, params) {
    queries.push([sql, params])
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

test('sales require a session and unknown or malformed sale ids give 404', async () => {
  for (const [method, suffix] of [['GET',''], ['POST',''], ['GET','/x'], ['PUT','/x'], ['DELETE','/x']]) {
    await api(method, suffix, undefined, 401)
  }
  for (const id of ['bad', crypto.randomUUID()]) {
    for (const method of ['GET','PUT','DELETE']) await api(method, '/' + id, method === 'PUT' ? sale : undefined, 404)
  }
})

test('sales validate query parameters', async () => {
  for (const filter of ['extra=x','from=2026-02-29','to=1999-12-30','customerId=x','supplierId=x',
    'from=2026-12-05&to=2026-12-04','to=2026-12-05&to=2026-12-05']) {
    await api('GET', '?' + filter, undefined, 400)
  }
})

test('sales sorted numerically within date, filtered inclusively without losing other lines', async () => {
  await db.exec('ALTER TABLE sales ALTER COLUMN sale_no RESTART WITH 44')
  const a = await post({ ...sale, items: [{ ...line, supplierId: supplier2 }, line] })
  await db.exec('ALTER TABLE sales ALTER COLUMN sale_no RESTART WITH 12345')
  const b = await post({ ...sale, customerId: customer2 })
  const c = await post({ ...sale, saleDate: '2026-12-04' })
  assert.equal(a.code, 'PK0044')
  assert.equal(b.code, 'PK12345')
  assert.deepEqual(await api('GET', ''), [b,a,c])
  assert.deepEqual(await api('GET', '?to=2026-12-04'), [c])
  assert.deepEqual(await api('GET', '?from=2026-12-05'), [b,a])
  assert.deepEqual(await api('GET', '?customerId=' + customerId), [a,c])
  assert.deepEqual(await api('GET', '?supplierId=' + supplier2), [a])
  const filter = '?from=2026-12-05&to=2026-12-05&customerId=' + customerId + '&supplierId='
  assert.deepEqual(await api('GET', filter + supplierId), [a])
  for (const key of ['customerId','supplierId']) assert.deepEqual(await api('GET', '?' + key + '=' + crypto.randomUUID()), [])
})

test('sales write lock first, compute exact amounts, replace all fields and cascade delete', async () => {
  const first = { ...line, soldQuantity: 0.8, deadQuantity: 0.3 }
  const second = { ...line, soldQuantity: 1.005, unitPrice: 1000 }
  const saved = await post({ ...sale, note: ' a\nb ', items: [first, second] })
  const { id, items, createdAt, updatedAt } = saved
  assert.deepEqual(saved, { ...sale, id, note: 'a\nb', code: 'PK0001', isLocked: false,
    createdAt: new Date(createdAt).toISOString(), updatedAt: new Date(updatedAt).toISOString(),
    totalAmount: 1006, items: [{ ...first, id: items[0].id, amount: 1 }, { ...second, id: items[1].id, amount: 1005 }] })
  assert.deepEqual(await api('GET', '/' + id), saved)
  const next = { ...sale, customerId: customer2, saleDate: '2026-12-06' }
  const changed = await put(id, { ...next, note: '   ' })
  assert.ok(changed.updatedAt > updatedAt)
  assert.ok(items.every(item => item.id !== changed.items[0].id))
  assert.deepEqual(changed, { ...saved, ...next, updatedAt: changed.updatedAt, totalAmount: 1,
    items: [{ ...line, amount: 1, id: changed.items[0].id }] })
  await api('DELETE', '/' + id + '?updatedAt=' + changed.updatedAt, undefined, 204)
  assert.deepEqual(await api('GET', ''), [])
  assert.deepEqual((await query('SELECT id FROM sale_items')).rows, [])
  const locks = queries.flatMap(([sql], i) => sql === 'BEGIN' ? [queries[i+1]] : [])
  assert.equal(locks.length, 3)
  for (const [sql, params] of locks) {
    assert.match(sql, /^SELECT pg_advisory_xact_lock\(\$1\)/i)
    assert.equal(params.length, 1)
    assert.notEqual(Number(params[0]), 12001)
    assert.deepEqual(params, locks[0][1])
  }
})

test('sales reject invalid fields, unsafe gross even with dead quantity, and roll back unknown references', async () => {
  const max = Number.MAX_SAFE_INTEGER
  const saved = await post({ ...sale, items: [{ ...line, unitPrice: max }] })
  assert.equal(saved.totalAmount, max)
  const unknown = crypto.randomUUID()
  const invalid = [{ items: [] }, { code: 'PK' }, { saleDate: '2026-02-30' }, { note: 'a\0' },
    { note: undefined }, { customerId: unknown }, { items: [{ ...line, unitPrice: max, deadQuantity: 1 },
      { ...line, soldQuantity: 0.001 }] }]
  for (const fields of [{ amount: 0 }, { supplierId: unknown }, { seafoodId: unknown },
    { soldQuantity: 0 }, { soldQuantity: 1e9 }, { deadQuantity: -1 }, { deadQuantity: 2 },
    ...[-1, 0.1, max+1, '1'].map(unitPrice => ({ unitPrice })),
    ...[0.0004, 1.2345, '1', null].flatMap(value => [{ soldQuantity: value }, { soldQuantity: 2, deadQuantity: value }])]) {
    invalid.push({ items: [line, { ...line, ...fields }] })
  }
  for (const fields of invalid) {
    await post({ ...sale, ...fields }, 400)
    await put(saved.id, { ...sale, note: 'changed', ...fields }, 400)
  }
  assert.deepEqual(await api('GET', ''), [saved])
  await post({ ...sale, items: [{ ...line, soldQuantity: 999999999.999, unitPrice: 0 }, { ...line, soldQuantity: 0.001 }] })
})

for (const status of ['CLOSED','SETTLED']) {
  test('customer period ' + status + ' checks changed customer or date only', async () => {
    const saved = await post(sale)
    await period('CUSTOMER', customerId, status)
    assert.equal(await post(sale, 409), 'Ngày 05/12/2026 đã nằm trong bảng kê BK0001. Vui lòng chọn ngày thuộc kỳ sau.')
    assert.equal(queries.at(-1)[0], 'ROLLBACK')
    await post({ ...sale, saleDate: '2026-12-01' }, 409)
    await put(saved.id, { ...sale, note: 'ok', items: [line,line] })
    const other = await post({ ...sale, customerId: customer2 })
    const later = await post({ ...sale, saleDate: '2026-12-06' })
    await put(other.id, sale, 409)
    await put(later.id, sale, 409)
  })
}

for (const [type,status] of [['CUSTOMER','CLOSED'], ['SUPPLIER','SETTLED'], ['CUSTOMER','CANCELLED']]) {
  test(type + ' ' + status + ' statement lines control sale locks', async () => {
    const saved = await post({ ...sale, items: [line,line] })
    const statement = await period(type, type === 'CUSTOMER' ? customerId : supplierId, status)
    const locked = status !== 'CANCELLED'
    await query(`INSERT INTO statement_items(statement_id,statement_type,sale_item_id,transaction_date,
      seafood_name,quantity,dead_quantity,unit_price,amount,released_at)
      VALUES ($1,$2,$3,'2026-12-05','Crab',1,0,1,1,$4)`, [statement,type,saved.items[1].id,locked ? null : new Date()])
    const path = '/' + saved.id
    assert.equal((await api('GET', path)).isLocked, locked)
    if (locked) {
      const body = { ...sale, saleDate: '2026-12-03', items: [{ ...line, deadQuantity: 1 }] }
      assert.equal(await api('PUT', path, body, 409, 'SALE_LOCKED'), 'Không thể sửa phiếu đã chốt bảng kê')
      assert.equal(await api('DELETE', path, undefined, 409, 'SALE_LOCKED'), 'Không thể xóa phiếu đã chốt bảng kê')
      assert.deepEqual(await api('GET', path), { ...saved, isLocked: true })
    } else {
      await post(sale)
      const changed = await put(saved.id, sale)
      await api('DELETE', path + '?updatedAt=' + changed.updatedAt, undefined, 204)
      assert.deepEqual((await query('SELECT sale_item_id FROM statement_items')).rows, [{ sale_item_id: null }])
    }
  })
}
