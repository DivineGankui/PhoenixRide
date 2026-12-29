import test from 'node:test'
import assert from 'node:assert/strict'
import { validateRequest } from '../src/delivery.js'
import { services } from '../src/content.js'

const delivery = {
  name: 'Test Customer',
  phone: '+233 20 000 0000',
  pickup: 'Accra Mall',
  destination: 'East Legon',
  type: 'Local Delivery',
}

test('all six services support delivery requests', () => {
  assert.equal(services.length, 6)
  for (const service of services) {
    const data = { ...delivery, type: service.name }
    assert.deepEqual(validateRequest(data), {})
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
test('empty locations prompt for both addresses before comparing them', () => {
  const issues = validateRequest({ ...delivery, pickup: '  ', destination: ' ' })
  assert.equal(issues.pickup, 'Please complete this field.')
  assert.equal(issues.destination, issues.pickup)
})
