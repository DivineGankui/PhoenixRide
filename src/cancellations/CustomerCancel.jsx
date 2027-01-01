import { useState } from 'react'
import { AlertTriangle, CircleX, PhoneCall } from 'lucide-react'
import Reason from './Reason.jsx'
import './cancellations.css'

export default function CustomerCancel({ order, send, done }) {
  const [expected, confirm] = useState('')
  const [reason, select] = useState('')
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  if (['delivered', 'cancelled'].includes(order.status)) return null
  if (!['received', 'confirmed'].includes(order.status))
    return (
      <a className="cx-help" href="/#contact">
        <PhoneCall size={16} />
        Already picked up? Contact dispatch
      </a>
    )
  async function cancel(e) {
    e.preventDefault()
    if (busy || !reason) return
    wait(true)
    fail('')
    try {
      const updated = await send(
        'cancel',
        { number: order.number, expected, reason },
        AbortSignal.timeout(15000),
      )
      if (updated) done(updated)
    } catch (err) {
      fail(
        err.responseMessage ||
          'Unable to confirm cancellation. Check delivery history before retrying.',
      )
    } finally {
      wait(false)
    }
  }
  if (!expected)
    return (
      <button type="button" className="cx-start" onClick={() => confirm(order.status)}>
        <CircleX size={16} />
        Cancel delivery
      </button>
    )
  const payment = order.payment
  return (
    <form onSubmit={cancel} className="cx-confirm">
      <strong>
        <AlertTriangle size={19} />
        Cancel this delivery?
      </strong>
      <p>
        This is final.{' '}
        {payment?.paidAt
          ? 'Dispatch will review your Mobile Money payment for a full test refund.'
          : payment?.method === 'momo'
            ? 'Do not complete any open checkout. Dispatch will review any late payment.'
            : 'No cash will be due.'}
      </p>
      <Reason value={reason} change={select} disabled={busy} />
      {error && <p role="alert">{error}</p>}
      <div className="cx-actions">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            confirm('')
            fail('')
            select('')
          }}
        >
          Keep delivery
        </button>
        <button type="submit" disabled={!reason || busy}>
          {busy ? 'Cancelling…' : 'Yes, cancel'}
        </button>
      </div>
    </form>
  )
}
