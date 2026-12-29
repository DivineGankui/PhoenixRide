import test from 'node:test'
import assert from 'node:assert/strict'
import { post } from '../src/api.js'

test('sends tracking numbers in a CSRF protected JSON body', async (t) => {
  const data = { number: 'PR-ABC' }
  const fetch = t.mock.method(globalThis, 'fetch', async (path, init) => {
    if (path === '/api/csrf/') return Response.json({ token: 'test' })
    return Response.json({ ...data, status: 'Received', steps: ['Received'] })
  })
  assert.equal((await post('track', data)).status, 'Received')
  const [url, options] = fetch.mock.calls[1].arguments
  assert.equal(url, '/api/track/')
  assert.equal(options.headers['X-CSRFToken'], 'test')
  assert.equal(options.method, 'POST')
  assert.deepEqual(JSON.parse(options.body), data)
})

test('booking validation errors are available to the form', async (t) => {
  t.mock.method(globalThis, 'fetch', async (path) =>
    path === '/api/csrf/'
      ? Response.json({ token: 'test' })
      : Response.json({ error: 'Invalid', fields: { name: ['Required'] } }, { status: 400 }),
  )
  await assert.rejects(post('deliveries', {}), { status: 400, fields: { name: ['Required'] } })
})

test('a static host response cannot be treated as a successful booking', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('<html>'))
  await assert.rejects(post('deliveries', {}), /Cannot reach/)
})
