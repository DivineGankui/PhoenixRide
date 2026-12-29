import test from 'node:test'
import assert from 'node:assert/strict'
import { contact, prepareRequest, trackParcel, validateRequest } from '../src/delivery.js'
import { services } from '../src/content.js'

const delivery = {
  name: 'Test Customer',
  phone: '+233 20 000 0000',
  pickup: 'Accra Mall',
  destination: 'East Legon',
  type: 'Local Delivery',
}

test('the existing tracking number works with whitespace and lowercase', () => {
  const sample = trackParcel(' pr-2026-00001 ')
  assert.equal(sample.steps[sample.currentStep], 'Out for delivery')
})
test('unknown or blank numbers never show a sample shipment', () => {
  for (const code of ['', 'PR-2026-00002', 'abc']) assert.equal(trackParcel(code), null)
})
test('all six services support delivery requests', () => {
  assert.equal(services.length, 6)
  for (const service of services) {
    const data = { ...delivery, type: service.name }
    assert.deepEqual(validateRequest(data), {})
    assert.ok(prepareRequest(data).message.includes(service.name))
  }
})
test('blank fields, including whitespace, cannot be reviewed', () => {
  for (const key of Object.keys(delivery))
    assert.ok(validateRequest({ ...delivery, [key]: '   ' })[key])
})
test('rejects invalid phone numbers and duplicate addresses', () => {
  for (const phone of ['words', '123', '2330123456789012']) {
    assert.ok(validateRequest({ ...delivery, phone }).phone)
  }
  assert.ok(validateRequest({ ...delivery, destination: ' accra MALL ' }).destination)
})
test('a message preserves punctuation, line breaks and customer details', () => {
  const notes = 'Ring #3 & ask for Kofi\nTotal 25% + 1'
  const draft = prepareRequest({ ...delivery, notes, package: 'Books' })
  const link = new URL(draft.email)
  assert.equal(link.pathname, contact.email)
  assert.equal(link.searchParams.get('body'), draft.message)
  assert.ok(draft.message.endsWith(notes))
  assert.ok(draft.message.includes('Package: Books'))
  if (contact.whatsapp)
    assert.equal(new URL(draft.whatsapp).searchParams.get('text'), draft.message)
  else assert.equal(draft.whatsapp, '')
})
