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
const queries = []
const transaction = run => database.transaction(run, async () => ({
  query(sql, params) {
    queries.push([sql, params])
    return query(sql, params)
  },
  release() {},
}))
let server, cookie
before(async () => {
  await migrate({ query: (sql, params) => params ? query(sql, params) : db.exec(sql) }, 'backend/migrations')
  await query("INSERT INTO users(username,password_hash) VALUES ('admin',$1)", [await hashPassword('test')])
  await query("INSERT INTO seafood(id,name,category) VALUES ($1,'Crab','CRAB')", [key.seafoodId])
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

const key = { priceDate: '2026-12-05', seafoodId: crypto.randomUUID(), customerId: null }
const price = { ...key, priceDate: '2026-12-06', unitPrice: 10 }

for (const [name, upserts, removals, writes] of [
  ['upserts only', [price], [], ['INSERT']],
  ['removals only', [], [key], ['DELETE']],
  ['mixed', [price], [key], ['DELETE', 'INSERT']],
]) {
  test(`daily prices lock before writes for ${name}`, async () => {
    queries.length = 0
    const response = await request('daily-prices', 'PUT', { upserts, removals })
    assert.equal(response.status, 200)
    assert.equal((await response.json()).items.length, upserts.length)
    assert.equal(queries[0][0], 'BEGIN')
    assert.deepEqual(queries[1], ['SELECT pg_advisory_xact_lock($1)', [12003]])
    assert.deepEqual(queries.slice(2).map(([sql]) => sql.trim().split(/\s+/)[0]), [...writes, 'COMMIT'])
    assert.ok(!queries.some(([sql, params]) => sql.includes('12002') || params?.includes(12002)))
  })
}

test('invalid daily prices never open a transaction', async () => {
  queries.length = 0
  const response = await request('daily-prices', 'PUT', { upserts: [], removals: [] })
  assert.equal(response.status, 400)
  assert.equal((await response.json()).error.code, 'INVALID_INPUT')
  assert.deepEqual(queries, [])
})
