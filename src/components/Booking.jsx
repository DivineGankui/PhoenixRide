import { CustomerPayment, MethodPicker } from '../payments/Payment.jsx'
import { AreaList, FareCard, useFare } from '../pricing/Fare.jsx'
import { useState, useRef, useEffect } from 'react'
import {
  Check,
  ChevronDown,
  Copy,
  ScanLine,
  PackageCheck,
  Pencil,
  CircleDot,
  MapPin,
  Repeat2,
  ClipboardCheck,
} from 'lucide-react'
import { services } from '../content.js'
import { post } from '../api.js'
import { validateRequest, requiredFields } from '../delivery.js'
import RouteSummary from './RouteSummary.jsx'
import ParcelArt from './ParcelArt.jsx'

const empty = { name: '', phone: '', pickup: '', destination: '', package: '', notes: '' }

// 01. The customer explicitly submits only after reviewing the details.
function Receipt({ number, fare, payment, onTrack, onReset }) {
  const [feedback, setFeedback] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(number)
      setFeedback('Tracking number copied.')
    } catch {
      setFeedback('Select and copy the tracking number above.')
    }
  }
  return (
    <div className="receipt">
      <span className="icon">
        <PackageCheck aria-hidden="true" />
      </span>
      <h3 tabIndex={-1}>Request received</h3>
      <p>Save your tracking number to check payment and delivery updates.</p>
      {fare && <FareCard fare={fare} />}
      <div className="receipt-number">
        <strong>{number}</strong>
        <button type="button" aria-label="Copy tracking number" onClick={copy}>
          <Copy size={19} />
        </button>
      </div>
      <span role="status">{feedback}</span>
      <CustomerPayment number={number} initial={payment} />
      <a className="book-account" href="/customer/">
        Open customer dashboard →
      </a>
      <div className="actions">
        <a className="btn" href="#tracking" onClick={() => onTrack({ number })}>
          <ScanLine aria-hidden="true" />
          Track delivery
        </a>
        <button type="button" onClick={onReset}>
          Book another delivery
        </button>
      </div>
    </div>
  )
}

function Review({ data, quote, method, setMethod, onEdit, onSubmit, busy, failure }) {
  return (
    <div className="review">
      <div className="review-heading">
        <h3>Review your request</h3>
        <button type="button" disabled={busy} onClick={onEdit}>
          <Pencil />
          Edit details
        </button>
      </div>
      <dl>
        {[
          ['Service', data.type],
          ['Pickup', data.pickup],
          ['Drop-off', data.destination],
          ['Full name', data.name],
          ['Phone', data.phone],
          ['Package', data.package],
          ['Notes', data.notes],
        ].map(
          ([key, value]) =>
            value.trim() && (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value.trim()}</dd>
              </div>
            ),
        )}
      </dl>
      <FareCard {...quote} />
      {quote.fare && (
        <div className="book-account">
          {quote.account ? (
            <>
              Saving to <b>{quote.customerName}</b> · <a href="/customer/">My account</a>
            </>
          ) : (
            <>
              Booking as a guest.{' '}
              <a href="/customer/login/" target="_blank" rel="noreferrer">
                Sign in
              </a>{' '}
              in a new tab, then{' '}
              <button type="button" onClick={quote.retry}>
                refresh account
              </button>{' '}
              to save this delivery.
            </>
          )}
        </div>
      )}
      <MethodPicker
        method={method}
        change={setMethod}
        available={quote.momo}
        disabled={busy || quote.loading}
      />
      {failure ? <p role="alert">{failure}</p> : <p>We’ll confirm your pickup time by phone.</p>}
      <div className="actions">
        <button
          className="btn"
          type="button"
          disabled={busy || !quote.fare || (method === 'momo' && !quote.momo)}
          onClick={onSubmit}
        >
          <PackageCheck aria-hidden="true" />
          {busy ? 'Submitting…' : 'Submit delivery request'}
        </button>
      </div>
    </div>
  )
}

export default function Booking({ service, onSelect, onTrack }) {
  const [method, setMethod] = useState('cash')
  const [details, setDetails] = useState(empty)
  const [errors, setErrors] = useState({})
  const [reviewing, setReviewing] = useState(false)
  const [swaps, setSwaps] = useState(0)
  const panel = useRef(null)
  const data = { ...details, type: service }
  const quote = useFare(data)
  const issues = validateRequest(data)
  const completion = requiredFields.filter((name) => !issues[name]).length / requiredFields.length

  // Keep one key per draft. A lost response can be retried without a second booking.
  const submission = useRef(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [receipt, setReceipt] = useState('')
  async function submit() {
    if (busy || !quote.fare) return
    setFailure('')
    setBusy(true)
    try {
      const snapshot = JSON.stringify({ ...data, method })
      if (submission.current?.snapshot !== snapshot) {
        submission.current = { snapshot, id: crypto.randomUUID() }
      }
      const result = await post('deliveries', {
        ...data,
        requestId: submission.current.id,
        fareVersion: quote.fare.version,
        paymentMethod: method,
        account: quote.account,
      })
      submission.current = null
      setMethod('cash')
      setDetails(empty)
      setErrors({})
      setReviewing(false)
      onSelect('')
      setReceipt(result)
      requestAnimationFrame(() => {
        panel.current?.scrollIntoView({ block: 'start' })
        panel.current?.querySelector('.receipt h3')?.focus({ preventScroll: true })
      })
    } catch (err) {
      if (err.fareChanged) {
        quote.retry()
        requestAnimationFrame(() =>
          panel.current?.querySelector('.fare-card')?.scrollIntoView({ block: 'center' }),
        )
      }
      if (err.fields) {
        setErrors(
          Object.fromEntries(
            Object.entries(err.fields).map(([key, messages]) => [key, messages[0]]),
          ),
        )
        show(false)
      } else {
        setFailure(err.message)
      }
    } finally {
      setBusy(false)
    }
  }

  // A fresh choice from Services or Corporate keeps the addresses editable.
  useEffect(() => {
    if (service) setReceipt('')
    setReviewing(false)
  }, [service])

  function show(review) {
    setReviewing(review)
    requestAnimationFrame(() => {
      const card = panel.current
      if (!card) return
      card.scrollIntoView({ block: 'start' })
      card
        .querySelector(review ? '.review-heading button' : 'input')
        ?.focus({ preventScroll: true })
    })
  }
  function review(event) {
    event.preventDefault()
    setFailure('')
    setErrors(issues)
    const first = requiredFields.find((name) => issues[name])
    if (first) return event.currentTarget.elements.namedItem(first).focus()
    show(true)
  }
  function field(name) {
    const invalid = Boolean(errors[name]) && !(name === 'type' && service)
    return {
      name,
      value: data[name],
      required: requiredFields.includes(name),
      'aria-invalid': invalid,
      'aria-describedby': invalid ? name + '-error' : undefined,
      onChange(event) {
        const value = event.target.value
        if (name === 'type') onSelect(value)
        else setDetails((old) => ({ ...old, [name]: value }))
        setErrors((old) => ({
          ...old,
          [name]: '',
          ...(name === 'pickup' && details.destination.trim() ? { destination: '' } : {}),
        }))
      },
    }
  }
  function error(name) {
    return (
      errors[name] &&
      !(name === 'type' && service) && (
        <small role="alert" id={name + '-error'}>
          {errors[name]}
        </small>
      )
    )
  }
  function swap() {
    if (details.pickup === details.destination) return
    setSwaps((count) => count + 1)
    setDetails((old) => ({ ...old, pickup: old.destination, destination: old.pickup }))
    setErrors((old) => ({ ...old, pickup: '', destination: '' }))
  }

  return (
    <section id="delivery" className="section" aria-labelledby="booking-title">
      <div className="wrap booking-layout">
        <div data-reveal className="booking-intro">
          <div className="eyebrow">Delivery request</div>
          <h2 id="booking-title">Book a delivery</h2>
          <p>
            Include an area in each address to estimate the fare before booking. If the route needs
            a quote, we’ll call to agree on a fee.
          </p>
          <ParcelArt reviewing={reviewing} />
          {!receipt && <RouteSummary data={data} swapped={swaps} />}
        </div>
        <div className="booking" data-reveal ref={panel}>
          {receipt ? (
            <Receipt
              number={receipt.number}
              payment={receipt.payment}
              fare={receipt.fare}
              onTrack={onTrack}
              onReset={() => {
                setReceipt('')
                show(false)
              }}
            />
          ) : (
            <>
              <ol
                style={{ '--completion': (reviewing ? 1 : completion * 0.9) * 100 + '%' }}
                className="booking-stages"
                aria-label="Booking progress"
              >
                <li aria-current={!reviewing ? 'step' : undefined}>
                  <span>{reviewing ? <Check size={18} aria-label="Completed" /> : 1}</span>Delivery
                  details
                </li>
                <li aria-current={reviewing ? 'step' : undefined}>
                  <span>2</span>Review
                </li>
              </ol>
              {reviewing ? (
                <Review
                  data={data}
                  quote={quote}
                  method={method}
                  setMethod={setMethod}
                  busy={busy}
                  failure={failure}
                  onSubmit={submit}
                  onEdit={() => show(false)}
                />
              ) : (
                <form noValidate onSubmit={review}>
                  <AreaList areas={quote.areas} />
                  <div className="address-pair">
                    <label>
                      Pickup location
                      <span className="address-input">
                        <CircleDot aria-hidden="true" />
                        <input
                          {...field('pickup')}
                          list="fare-areas"
                          maxLength={100}
                          placeholder="Street or area, e.g. Osu"
                        />
                      </span>
                      {error('pickup')}
                    </label>
                    <button
                      type="button"
                      className="swap"
                      title="Swap pickup and drop-off"
                      aria-label="Swap pickup and drop-off"
                      onClick={swap}
                    >
                      <Repeat2
                        style={{ '--spin': swaps * 180 + 'deg' }}
                        aria-hidden="true"
                        size={19}
                      />
                    </button>
                    <label>
                      Drop-off location
                      <span className="address-input">
                        <MapPin aria-hidden="true" />
                        <input
                          {...field('destination')}
                          list="fare-areas"
                          maxLength={100}
                          placeholder="e.g. East Legon"
                        />
                      </span>
                      {error('destination')}
                    </label>
                  </div>
                  <label>
                    Delivery type
                    <span className="select">
                      <select {...field('type')}>
                        <option value="">Select a service</option>
                        {services.map(({ name }) => (
                          <option key={name}>{name}</option>
                        ))}
                      </select>
                      <ChevronDown aria-hidden="true" />
                    </span>
                    {error('type')}
                  </label>
                  <label>
                    Package <span className="optional">(optional)</span>
                    <input
                      {...field('package')}
                      maxLength={80}
                      placeholder="Documents, clothes, food"
                    />
                  </label>
                  <FareCard {...quote} />
                  <label>
                    Full name
                    <input
                      {...field('name')}
                      maxLength={100}
                      autoComplete="name"
                      placeholder="Your full name"
                    />
                    {error('name')}
                  </label>
                  <label>
                    Phone number
                    <input
                      {...field('phone')}
                      maxLength={100}
                      type="tel"
                      autoComplete="tel"
                      placeholder="059 123 4567"
                    />
                    {error('phone')}
                  </label>
                  <label className="full">
                    Notes <span className="optional">(optional)</span>
                    <span className="note-count" aria-hidden="true">
                      {details.notes.length} / 250
                    </span>
                    <textarea
                      {...field('notes')}
                      rows={2}
                      maxLength={250}
                      placeholder="Timing, directions or special instructions"
                    />
                  </label>
                  <button type="submit" className="btn full">
                    <ClipboardCheck aria-hidden="true" />
                    Review request
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  )
}
