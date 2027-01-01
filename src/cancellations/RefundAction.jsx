import { useState } from 'react'
import { RefreshCw, Undo2 } from 'lucide-react'
import { money } from '../pricing/Fare.jsx'
import { request, displayTime } from '../dispatch/api.js'
import RefundStatus from './RefundStatus.jsx'

export default function RefundAction({ order, updated, canRefund }) {
  const [confirm, show] = useState(false)
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const p = order.payment
  const r = p?.refund
  if (!r) return null
  const approve = r.status === 'awaiting'
  async function run() {
    if (busy) return
    wait(true)
    fail('')
    try {
      const body = approve
        ? { action: 'approve', amount: p.amount, reference: p.reference }
        : { action: 'check' }
      const next = await request('delivery/' + order.id + '/refund/', body)
      updated(next)
      show(false)
    } catch (e) {
      fail(e.message)
    } finally {
      wait(false)
    }
  }
  const canAct = canRefund && !['manual', 'processed'].includes(r.status)
  return (
    <div className="cx-refund">
      <RefundStatus payment={p} />
      {r.approved && (
        <small>
          Approved by {r.approver || 'former staff'} · {displayTime(r.approved)} GMT
        </small>
      )}
      {r.reference && <code>{r.reference}</code>}
      {canAct && !p.enabled && <p>Configure Paystack test mode to continue.</p>}
      {canAct &&
        p.enabled &&
        (approve ? (
          confirm ? (
            <div className="cx-confirm">
              <strong>Approve {money(p.amount)}?</strong>
              <p>
                Send the entire amount back to the original Mobile Money transaction in Paystack
                test mode.
              </p>
              <div className="cx-actions">
                <button disabled={busy} onClick={() => show(false)}>
                  Go back
                </button>
                <button disabled={busy} onClick={run}>
                  {busy ? 'Submitting…' : 'Confirm refund'}
                </button>
              </div>
            </div>
          ) : (
            <button className="primary" onClick={() => show(true)}>
              <Undo2 size={16} />
              Approve full refund
            </button>
          )
        ) : (
          <button className="outline" disabled={busy} onClick={run}>
            <RefreshCw size={16} className={busy ? 'spin' : ''} />
            {busy ? 'Checking…' : 'Check refund status'}
          </button>
        ))}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
