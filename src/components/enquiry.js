import { contact } from '../delivery.js'

export const topics = [
  'General enquiry',
  'Delivery support',
  'Business deliveries',
  'International shipping',
]

export function prepareEnquiry({ name, email, topic, message }) {
  const subject = topics.includes(topic) ? topic : topics[0]
  const body = [message.trim(), '', name.trim(), email.trim()].join('\n')
  const draft =
    'mailto:' +
    contact.email +
    '?subject=' +
    encodeURIComponent('PhoenixRide — ' + subject) +
    '&body=' +
    encodeURIComponent(body)
  return { draft, text: subject + '\n\n' + body }
}
