import assert from 'node:assert/strict'
import test from 'node:test'

const base = 'http://127.0.0.1:' + (process.env.PORT || 3000)

test('Express serves the compiled React app and can query PostgreSQL', async () => {
  const page = await fetch(base)
  assert.equal(page.status, 200)
  assert.match(await page.text(), /src="\/assets\/.*\.js"/)
  const response = await fetch(base + '/api/health', { signal: AbortSignal.timeout(60000) })
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.database, 'ok')
  assert.ok(Number.isFinite(Date.parse(result.checkedAt)))
  console.log(result)
})
