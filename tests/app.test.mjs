import assert from 'node:assert/strict'
import { IncomingMessage, ServerResponse } from 'node:http'
import test from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { createApp, checkQuery } from '../backend/app.ts'

// Exercise Express routing without opening a listening socket.
function health(app) {
  return new Promise((resolve, reject) => {
    const req = new IncomingMessage(null)
    req.method = 'GET'
    req.url = '/api/health'
    const res = new ServerResponse(req)
    res.end = body => resolve(new Response(body, { status: res.statusCode }))
    app(req, res, reject)
  })
}

test('Express returns the timestamp from PostgreSQL (PGlite)', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  let timestamp
  const app = createApp(async () => {
    timestamp = (await db.query(checkQuery)).rows[0].checked_at
    return timestamp
  })
  const response = await health(app)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { database: 'ok', checkedAt: timestamp.toISOString() })
})

test('Express returns 503 without leaking connection details', async () => {
  const app = createApp(async () => { throw new Error('private connection details') })
  const response = await health(app)
  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), { database: 'unavailable' })
})
