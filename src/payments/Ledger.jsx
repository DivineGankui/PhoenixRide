import RefundAction from '../cancellations/RefundAction.jsx'
import { useState } from 'react'
import {
  ArrowUpRight,
  ChevronRight,
  ChevronLeft,
  Wallet,
  ShieldCheck,
  RefreshCw,
  Inbox,
} from 'lucide-react'
import { request, displayTime } from '../dispatch/api.js'
import { money } from '../pricing/Fare.jsx'
import { Summary, states } from './Payment.jsx'
import './ledger.css'

export function StaffPayment({ order, edit, updated, canRefund }) {
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const p = order.payment
  if (!p) return null
  async function apply(action) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      updated(await request('delivery/' + order.id + '/payment/', { action, amount }))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="pm-box">
      <div className="pm-title">
        <Wallet size={18} />
        Payment
      </div>
      <Summary payment={p} />
      {p.paidAt && (
        <div className="pm-tip">
          {displayTime(p.paidAt)} GMT {p.collector && ' · ' + p.collector}
        </div>
      )}
      {p.reference && <small className="pm-ref">{p.reference}</small>}
      <RefundAction order={order} canRefund={canRefund} updated={updated} />
      {p.unconfirmed && (
        <div className="pm-tip">
          A checkout may still be open. Verify it before dismissing this cancellation.
        </div>
      )}
      {p.state === 'review' && !p.refund && (
        <div role="alert">
          Review the transaction in Paystack before taking further action. No automatic refund has
          been issued.
        </div>
      )}
      {p.state === 'cancelled' && p.reference && (
        <div className="pm-tip">Check Paystack for any late transfers.</div>
      )}
      {edit && p.state === 'quote' && (
        <form
          className="pm-form"
          onSubmit={(e) => {
            e.preventDefault()
            apply('quote')
          }}
        >
          <label>
            Agreed fee (GH₵)
            <input
              required
              inputMode="decimal"
              maxLength={9}
              value={amount}
              placeholder="0.00"
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <div className="pm-tip">
            Confirm this fee with the customer first. Once set, it cannot be edited.
          </div>
          <button className="primary" disabled={busy}>
            Set agreed fee
          </button>
        </form>
      )}
      {edit && p.reference && (!p.refund || p.refund.status === 'manual') && (
        <button type="button" className="pm-refresh" disabled={busy} onClick={() => apply('check')}>
          <RefreshCw size={15} />
          Verify with Paystack
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}

export default function Ledger({ data, query, filter, open }) {
  return (
    <div className="pm-ledger">
      <div className="pm-banner">
        <span>
          <Wallet size={24} />
        </span>
        <div>
          <h2>Delivery payments</h2>
          <p>Cash collections and Mobile Money test transactions</p>
        </div>
        <small>
          <ShieldCheck size={16} />
          Paystack · Test mode
        </small>
      </div>
      <div className="pm-tools">
        <strong>
          {data.total} {data.total === 1 ? 'payment' : 'payments'}
        </strong>
        <select
          aria-label="Payment method"
          value={query.service}
          onChange={(e) => filter({ service: e.target.value })}
        >
          <option value="">All methods</option>
          <option value="cash">Cash on delivery</option>
          <option value="momo">Mobile Money</option>
        </select>
        <select
          aria-label="Payment status"
          value={query.status}
          onChange={(e) => filter({ status: e.target.value })}
        >
          <option value="">All statuses</option>
          <option value="due">Outstanding</option>
          <option value="paid">Paid</option>
          <option value="quote">Awaiting quote</option>
          <option value="review">Needs review</option>
          <option value="refunding">Refund in progress</option>
          <option value="refunded">Refunded</option>
        </select>
      </div>
      {!data.rows.length ? (
        <div className="surface empty">
          <Inbox size={38} />
          <h3>No matching payments</h3>
          <p>Payment records begin with new bookings.</p>
        </div>
      ) : (
        <section className="surface pm-table">
          {data.rows.map((row, index) => (
            <button key={row.id} style={{ '--i': Math.min(5, index) }} onClick={() => open(row.id)}>
              <span>
                <strong>{row.number}</strong>
                <small>{row.service}</small>
              </span>
              <span>
                {row.method === 'momo' ? 'Mobile Money · Test' : 'Cash on delivery'}
                <small>
                  {row.paidAt ? displayTime(row.paidAt) + ' GMT' : row.sample ? 'Sample fare' : ''}
                </small>
              </span>
              <span className="pm-tag" data-state={row.state}>
                {states[row.state]}
              </span>
              <b>{row.amount ? money(row.amount) : 'To quote'}</b>
              <ArrowUpRight size={17} />
            </button>
          ))}
        </section>
      )}
      {data.pages > 1 && (
        <div className="pages">
          <button
            className="icon-btn"
            aria-label="Previous payments"
            disabled={data.page <= 1}
            onClick={() => filter({ page: data.page - 1 })}
          >
            <ChevronLeft />
          </button>
          {data.page} / {data.pages}
          <button
            className="icon-btn"
            aria-label="Next payments"
            disabled={data.page >= data.pages}
            onClick={() => filter({ page: data.page + 1 })}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </div>
  )
}
