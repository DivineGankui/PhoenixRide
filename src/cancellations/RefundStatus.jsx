import { CheckCircle2, CircleAlert, Clock3, RotateCcw } from 'lucide-react'
import { money } from '../pricing/Fare.jsx'
import './cancellations.css'

export const names = {
  awaiting: 'Awaiting approval',
  submitting: 'Submitting refund',
  pending: 'Refund pending',
  processing: 'Processing refund',
  processed: 'Refund processed',
  manual: 'Check payment',
  'needs-attention': 'Action required',
  failed: 'Refund failed',
  unknown: 'Check refund',
}
const explanations = {
  awaiting: 'Dispatch must approve the full test refund.',
  submitting: 'The request has been saved. Waiting for confirmation from Paystack.',
  pending: 'Paystack has received the request.',
  processing: 'Paystack is processing the request.',
  processed: 'Paystack confirmed this test refund. No real money moved.',
  manual: 'Dispatch must check the original charge before issuing a refund.',
  'needs-attention': 'Paystack needs more information. Contact dispatch.',
  failed: 'Paystack reported a failed refund. Contact dispatch for help.',
  unknown:
    'Confirmation is missing. Dispatch must check with Paystack before taking any further action.',
}
export default function RefundStatus({ payment: p }) {
  const r = p?.refund
  if (!r) return null
  const done = r.status === 'processed'
  const issue = ['manual', 'failed', 'needs-attention', 'unknown'].includes(r.status)
  const Icon = done
    ? CheckCircle2
    : issue
      ? CircleAlert
      : r.status === 'awaiting'
        ? RotateCcw
        : Clock3
  return (
    <div
      role="status"
      className="cx-progress"
      data-mode={done ? 'done' : issue ? 'issue' : 'pending'}
      key={r.status}
    >
      <div>
        <Icon size={18} />
        <strong>{names[r.status]}</strong>
        {r.amount && <b>{money(r.amount)}</b>}
      </div>
      <p>{explanations[r.status]}</p>
      {r.additionalCharge && (
        <p role="alert">This refund covers one payment. Dispatch must review a second charge.</p>
      )}
      {!issue && (
        <div className="cx-track" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <i key={i} data-on={i === 0 || done || (i === 1 && r.approved != null)} />
          ))}
        </div>
      )}
      {r.processed && (
        <small>
          {new Date(r.processed).toLocaleString('en-GB', {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: 'Africa/Accra',
          })}{' '}
          GMT
        </small>
      )}
    </div>
  )
}
