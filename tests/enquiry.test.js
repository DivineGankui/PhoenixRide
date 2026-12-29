import assert from 'node:assert/strict'
import test from 'node:test'
import { prepareEnquiry, topics } from '../src/components/enquiry.js'
import { contact } from '../src/delivery.js'

const enquiry = {
  name: '  Test Sender ',
  email: 'sender+shop@example.com',
  topic: 'Business deliveries',
  message: ' Can you collect from A & B?\nBox #3 costs 10% more. ',
}

test('each topic opens a draft addressed to PhoenixRide', () => {
  for (const topic of topics) {
    const url = new URL(prepareEnquiry({ ...enquiry, topic }).draft)
    assert.equal(url.protocol, 'mailto:')
    assert.equal(url.pathname, contact.email)
    assert.equal(url.searchParams.get('subject'), 'PhoenixRide — ' + topic)
  }
})

test('the email and copied message preserve punctuation, line breaks and reply details', () => {
  const { draft, text } = prepareEnquiry(enquiry)
  const body =
    'Can you collect from A & B?\nBox #3 costs 10% more.\n\nTest Sender\nsender+shop@example.com'
  assert.equal(new URL(draft).searchParams.get('body'), body)
  assert.equal(text, 'Business deliveries\n\n' + body)
})

test('unrecognized topics fall back to a general enquiry', () => {
  const { draft } = prepareEnquiry({ ...enquiry, topic: 'other', message: 'A? &more=1' })
  const params = new URL(draft).searchParams
  assert.equal(params.get('subject'), 'PhoenixRide — General enquiry')
  assert.deepEqual([...params.keys()], ['subject', 'body'])
})
