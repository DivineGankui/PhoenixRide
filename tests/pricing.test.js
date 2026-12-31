import test from 'node:test'
import assert from 'node:assert/strict'
import { preview } from '../src/pricing/preview.js'
import { post } from '../src/api.js'

const rates = { A: 'Osu, Ridge', B: 'Madina', AB: '0.20', local: '15.10', sample: 'yes' }
test('route fees are symmetric and calculated in pesewas', () => {
  const quote = preview(rates, 'local', 'A', 'B')
  assert.equal(quote.total, '15.30')
  assert.equal(quote.origin, 'Osu')
  assert.equal(quote.sample, true)
  assert.equal(preview(rates, 'local', 'B', 'A').total, quote.total)
})
test('manual quotes and invalid draft prices never appear as free', () => {
  assert.equal(preview({ ...rates, local: '' }, 'local', 'A', 'B').manual, 'service')
  for (const AB of ['0.003', '-2', '', 'x'])
    assert.equal(preview({ ...rates, AB }, 'local', 'A', 'B'), null)
})
test('fare preview does not require a tracking number', async (t) => {
  const fare = { total: '20.00', version: '0' }
  t.mock.method(globalThis, 'fetch', async (path) =>
    Response.json(path.includes('csrf') ? { token: 'test' } : { fare }),
  )
  assert.deepEqual((await post('fare', {})).fare, fare)
})
test('booking callers can detect stale estimates', async (t) => {
  t.mock.method(globalThis, 'fetch', async (path) =>
    path.includes('csrf')
      ? Response.json({ token: 'test' })
      : Response.json({ fareChanged: true }, { status: 409 }),
  )
  await assert.rejects(post('deliveries', {}), { status: 409, fareChanged: true })
})
