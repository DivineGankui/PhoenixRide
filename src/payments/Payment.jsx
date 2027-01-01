import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Banknote,
  Check,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  Smartphone,
  ShieldCheck,
  Wallet,
} from 'lucide-react'
import RefundStatus from '../cancellations/RefundStatus.jsx'
import { post } from '../api.js'
import { money } from '../pricing/Fare.jsx'
import './payment.css'

export const states = {
  cash: 'Cash due',
  due: 'Awaiting payment',
  quote: 'Awaiting quote',
  paid: 'Paid',
  failed: 'Failed',
  abandoned: 'Incomplete',
  pending: 'Verification pending',
  cancelled: 'Cancelled',
  review: 'Needs review',
  refunding: 'Refund in progress',
  refunded: 'Refunded',
}

export function MethodPicker({ method, change, available, disabled }) {
  return (
    <div className="pm-select" role="radiogroup" aria-label="Payment method">
      <div className="pm-title">
        <Wallet size={18} />
        Payment method
      </div>
      <div className="pm-options">
        {[
          [
            'momo',
            Smartphone,
            'Mobile Money',
            available ? 'Paystack · Test mode' : 'Currently unavailable',
          ],
          ['cash', Banknote, 'Cash on delivery', 'Pay the rider at drop-off'],
        ].map(([id, Icon, label, hint]) => (
          <label key={id}>
            <input
              type="radio"
              checked={method === id}
              disabled={disabled || (id === 'momo' && !available)}
              name="paymentMethod"
              value={id}
              onChange={() => change(id)}
            />
            <span className={'pm-symbol pm-' + id}>
              <Icon size={21} />
            </span>
            <span>
              <strong>{label}</strong>
              <small>{hint}</small>
            </span>
            <span className="pm-dot">
              <Check size={12} strokeWidth={3} />
            </span>
          </label>
        ))}
      </div>
      <div className="pm-tip" key={method}>
        <ShieldCheck size={16} />
        {method === 'momo'
          ? 'Test checkout only. You’ll receive a tracking number before continuing to Paystack.'
          : 'No prepayment. Pay the delivery fee in cash when the parcel arrives.'}
      </div>
    </div>
  )
}

export function Summary({ payment: p }) {
  if (!p) return null
  const mobile = p.method === 'momo'
  const Icon = p.state === 'paid' ? CheckCircle2 : mobile ? Smartphone : Banknote
  return (
    <div className="pm-summary" data-state={p.state} key={p.state}>
      <span className={'pm-symbol pm-' + p.method}>
        <Icon size={20} />
      </span>
      <span>
        <strong>{mobile ? 'Mobile Money · Test' : 'Cash on delivery'}</strong>
        <small>
          {states[p.state]}
          {p.sample ? ' · Sample fare' : ''}
        </small>
      </span>
      {p.amount && <b>{money(p.amount)}</b>}
    </div>
  )
}

const storageKey = 'phoenixride-checkout'
export function returningBooking() {
  if (window.location.hash !== '#payment-return') return null
  try {
    const number = sessionStorage.getItem(storageKey)
    return number ? { number, returning: true } : null
  } catch {
    return null
  }
}

export function CustomerPayment({ number, initial, returning = false }) {
  const [info, setInfo] = useState(initial)
  const [locked, lock] = useState(false)
  const [signIn, setSignIn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const request = useRef(null)
  async function run(action, fields = {}) {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError('')
    try {
      const data = await post('payments', { number, action, ...fields }, controller.signal)
      if (controller.signal.aborted) return
      lock(!!data.locked)
      setSignIn(!!data.signIn)
      setInfo(data.payment)
      if (data.checkout) {
        const url = new URL(data.checkout)
        if (url.origin !== 'https://checkout.paystack.com')
          throw Error('Invalid checkout destination.')
        try {
          sessionStorage.setItem(storageKey, number)
        } catch {
          /* Reopen from tracking instead. */
        }
        window.location.assign(url.href)
      }
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message)
    } finally {
      if (!controller.signal.aborted) {
        request.current = null
        setBusy(false)
      }
    }
  }
  useEffect(() => {
    if (!initial) run(returning ? 'check' : 'status')
    const restore = (event) => {
      if (event.persisted) run('check')
    }
    window.addEventListener('pageshow', restore)
    return () => {
      window.removeEventListener('pageshow', restore)
      request.current?.abort()
      request.current = null
    }
  }, [number])
  const pending = info?.state === 'pending'
  const mobile = info?.method === 'momo'
  const canPay = mobile && ['due', 'failed', 'abandoned', 'pending'].includes(info.state)
  const canRefresh =
    info &&
    (info.unconfirmed ||
      (info.refund && !info.refund.processed) ||
      !['paid', 'cancelled', 'review', 'refunded'].includes(info.state))
  return (
    <div className="pm-box">
      <div className="pm-title">
        <Wallet size={18} />
        Delivery payment
      </div>
      {signIn && (
        <a className="pm-refresh" href="/customer/">
          Sign in to the booking account to see payment details →
        </a>
      )}
      {locked && !signIn && (
        <form
          className="pm-form"
          onSubmit={(e) => {
            e.preventDefault()
            run('check', { phone })
          }}
        >
          <label>
            Booking phone number
            <input
              type="tel"
              required
              maxLength={100}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Number used to book"
            />
          </label>
          <button className="pm-action" disabled={busy}>
            <LockKeyhole size={16} />
            View payment
          </button>
        </form>
      )}
      {info && (
        <>
          <Summary payment={info} />
          {info.state === 'quote' && (
            <div className="pm-tip">
              <Clock3 size={16} />
              Dispatch will confirm your fee. Check back here using your tracking number.
            </div>
          )}
          <RefundStatus payment={info} />
          {info.state === 'cancelled' && (
            <div className="pm-tip">
              {info.unconfirmed
                ? 'Do not complete checkout. Check again if you already approved payment.'
                : 'Delivery cancelled. No payment is due.'}
            </div>
          )}
          {info.state === 'review' && !info.refund && (
            <div className="pm-tip">Contact dispatch about this payment. Do not pay again.</div>
          )}
          {info.state === 'paid' && (
            <div className="pm-tip">
              <CheckCircle2 size={16} />
              {mobile
                ? 'Test payment verified. No real money was collected.'
                : 'Cash collection recorded.'}
            </div>
          )}
          {canPay && !info.enabled && (
            <div className="pm-tip">Checkout is unavailable. Please contact dispatch.</div>
          )}
          {canPay && info.enabled && (
            <form
              className="pm-form"
              onSubmit={(e) => {
                e.preventDefault()
                run('start', pending ? {} : { email })
              }}
            >
              {pending ? (
                <div className="pm-tip">
                  Already approved? Check the status before resuming checkout.
                </div>
              ) : (
                <label>
                  Email for Paystack receipt
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </label>
              )}
              <button className="pm-action" disabled={busy}>
                <ArrowUpRight size={18} />
                {pending ? 'Resume Paystack checkout' : 'Test payment · ' + money(info.amount)}
              </button>
              <div className="pm-tip">
                <LockKeyhole size={15} />
                Use test details on Paystack. Never share your PIN or OTP with PhoenixRide.
              </div>
            </form>
          )}
        </>
      )}
      {error && <div role="alert">{error}</div>}
      {busy ? (
        <div role="status" className="pm-tip">
          <LoaderCircle className="pm-loading" size={15} />
          Checking payment…
        </div>
      ) : (
        (canRefresh || (!locked && error)) && (
          <button type="button" className="pm-refresh" onClick={() => run('check')}>
            <RefreshCw size={15} />
            Check payment status
          </button>
        )
      )}
    </div>
  )
}
