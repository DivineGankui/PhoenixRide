import test from 'node:test'
import assert from 'node:assert/strict'
import { openJob, progressBody, visibleJobs } from '../src/rider/jobs.js'

const stages = ['received', 'confirmed', 'picked_up', 'in_transit', 'delivered']
const job = {
  id: 1,
  status: 'picked_up',
  number: 'PR-543-210',
  destination: 'East Legon',
  assignment_version: 2,
}

test('updates advance one step and include the current assignment version', () => {
  assert.deepEqual(progressBody(job, stages), {
    expected: 'picked_up',
    status: 'in_transit',
    version: '2',
  })
  for (const status of ['cancelled', 'delivered']) {
    assert.throws(() => progressBody({ ...job, status }, stages))
  }
})

test('an open job closes on removal, reassignment or status change', () => {
  const panel = { id: job.id, status: job.status, version: 2 }
  assert.equal(openJob([job], panel), job)
  assert.equal(openJob([], panel), null)
  assert.equal(openJob([{ ...job, assignment_version: 3 }], panel), null)
  assert.equal(openJob([{ ...job, status: 'confirmed' }], panel), null)
})

test('rider search and filters support active and closed jobs', () => {
  assert.deepEqual(visibleJobs([job], '', 'eastlegon'), [job])
  assert.deepEqual(visibleJobs([job], 'received', 'east'), [])
  const receipt = { number: 'PR-123-45', status: 'delivered' }
  assert.deepEqual(visibleJobs([receipt], 'delivered', 'pr12345'), [receipt])
})
