import test from 'node:test'
import assert from 'node:assert/strict'
import { assignmentBody, duty, matchesRider } from '../src/dispatch/fleet.js'

const rider = {
  id: 12,
  name: 'Demo Rider',
  area: 'East Legon',
  phone: '+233200000001',
  vehicle: 'bike',
  plate: 'M-26-111',
  onDuty: true,
  active: 0,
  revision: 3,
}

test('off duty overrides workload when grouping riders', () => {
  assert.equal(duty(rider), 'free')
  assert.equal(duty({ ...rider, active: 2 }), 'busy')
  assert.equal(duty({ ...rider, active: 1, onDuty: false }), 'off')
})

test('rider search handles name, vehicle, area, local and international phone formats', () => {
  const search = (term) => matchesRider(rider, term, { bike: 'Motorbike' })
  for (const term of ['demo', 'Legon', 'Motorbike', 'M26 111', '020 000 0001', '+233200000001']) {
    assert.equal(search(term), true, term)
  }
  assert.equal(search('unrelated'), false)
})

test('assignment requests carry the status and both version numbers', () => {
  assert.deepEqual(assignmentBody({ status: 'received', assignment_version: 0 }, rider), {
    expected: 'received',
    version: '0',
    rider: '12',
    revision: '3',
  })
  assert.deepEqual(assignmentBody({ status: 'confirmed', assignmentVersion: 2 }, null), {
    expected: 'confirmed',
    version: '2',
    rider: '',
    revision: '',
  })
})
