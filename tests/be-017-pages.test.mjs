import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { once } from 'node:events'

for (const built of [true, false]) test('loopback server and page fallback, built=' + built, async t => {
  const cwd = await mkdtemp(resolve(tmpdir(), 'fm-'))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  if (built) {
    await mkdir(resolve(cwd, 'dist/frontend'), { recursive: true })
    await writeFile(resolve(cwd, 'dist/frontend/index.html'), 'test page')
    await writeFile(resolve(cwd, 'dist/frontend/static'), 'file')
  }
  const child = spawn(process.execPath, [resolve('backend/server.ts')], { cwd, env: { PORT: '0' } })
  t.after(() => { child.kill() })
  const line = String((await once(child.stdout, 'data'))[0])
  assert.match(line, /http:\/\/127\.0\.0\.1:[1-9]\d*/)
  const origin = line.match(/http:\/\/127\.0\.0\.1:\d+/)[0]
  const get = (path, method = 'GET', accept = 'text/html') => fetch(origin + path, { method, headers: { accept } })
  const page = await get('/login')
  assert.equal(page.status, built ? 200 : 404)
  if (!built) {
    assert.ok(!(await page.text()).includes(cwd))
    return
  }
  assert.equal(await page.text(), 'test page')
  assert.equal(await (await get('/static')).text(), 'file')
  assert.equal((await get('/sales/123', 'HEAD')).status, 200)
  assert.equal((await get('/api/unknown')).status, 401)
  assert.equal((await get('/assets/x.js')).status, 404)
  assert.equal((await get('/login', 'POST')).status, 404)
  assert.equal((await get('/login', 'GET', 'application/json')).status, 404)
})
