import LiveTracking from '../live/LiveTracking.jsx'
import { CustomerPayment, returningBooking } from '../payments/Payment.jsx'
import TrackingNotice from '../notifications/TrackingNotice.jsx'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Search, MapPinned, CircleHelp, ScanLine, X } from 'lucide-react'
import Route from './Route.jsx'
import { post } from '../api.js'

function Shipment({ result, message, busy }) {
  if (!result) {
    const Icon = message ? CircleHelp : MapPinned
    return (
      <div className="route-message">
        <span className="icon">
          <Icon aria-hidden="true" />
        </span>
        <div>
          <h3>
            {busy
              ? 'Checking your delivery…'
              : message
                ? 'Unable to track delivery'
                : 'Delivery progress'}
          </h3>
          <p>
            {message ||
              (busy
                ? 'Please wait a moment.'
                : 'Your latest status and update time will appear here.')}
          </p>
        </div>
      </div>
    )
  }
  return (
    <>
      <div className="shipment-summary">
        <h3>{result.status}</h3>
        <span>{result.number}</span>
      </div>
      <p className="shipment-time">
        Updated{' '}
        <time dateTime={result.updatedAt}>
          {new Date(result.updatedAt).toLocaleString('en-GB', {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: 'Africa/Accra',
          })}
        </time>{' '}
        GMT
      </p>
      {result.cancelled ? (
        <p>
          This request has been cancelled. <a href="#contact">Contact PhoenixRide</a> for help.
        </p>
      ) : (
        <ol className="shipment-stages">
          {result.steps.map((step, index) => (
            <li
              key={step}
              aria-current={index === result.currentStep ? 'step' : undefined}
              style={{ '--order': index }}
            >
              <span>
                {index < result.currentStep && (
                  <Check size={14} strokeWidth={3} aria-hidden="true" />
                )}
              </span>
              {step}
            </li>
          ))}
        </ol>
      )}
      {message && <p>{message}</p>}
    </>
  )
}

export default function Tracking({ reduced, selection }) {
  const [returned] = useState(returningBooking)
  const search = useRef(null)
  useEffect(() => {
    if (window.location.hash === '#payment-return') {
      window.history.replaceState(null, '', '#tracking')
      document.getElementById('tracking')?.scrollIntoView({ behavior: 'instant' })
    }
    if (returned) lookup(returned.number)
  }, [returned])
  const [number, setNumber] = useState('')
  const [query, setQuery] = useState(null)
  const [result, setResult] = useState(null)
  const [message, setMessage] = useState('')
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)

  const dismissNotice = useCallback(() => setNotice(null), [])

  function edit(value) {
    setNotice(null)
    setNumber(value)
    setMessage('')
    setQuery(null)
    setResult(null)
    setBusy(false)
  }

  function lookup(value) {
    const code = value.trim().toUpperCase()
    edit(code)
    if (!code) return
    setBusy(true)
    setQuery({ number: code })
  }

  // Clicking Track on the receipt takes the customer straight to their own status.
  useEffect(() => {
    if (selection) lookup(selection.number)
  }, [selection])

  useEffect(() => {
    if (!query) return
    const controller = new AbortController()
    let lastStatus
    let timer
    async function refresh(first = false) {
      if (!first && document.hidden) {
        timer = setTimeout(refresh, 30000)
        return
      }
      try {
        const order = await post('track', query, controller.signal)
        if (controller.signal.aborted) return
        setMessage('')
        if (lastStatus && lastStatus !== order.status) setNotice(order)
        lastStatus = order.status
        setResult(order)
        if (order.final) return
      } catch (err) {
        if (controller.signal.aborted) return
        setMessage(first ? err.message : 'Could not refresh. Showing the last known status.')
        if (first) return
      } finally {
        if (!controller.signal.aborted) setBusy(false)
      }
      timer = setTimeout(refresh, 30000)
    }
    refresh(true)
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [query])

  return (
    <section id="tracking" className="section" aria-labelledby="tracking-title">
      {notice && <TrackingNotice order={notice} dismiss={dismissNotice} />}
      <div className="wrap tracking-layout">
        <div data-reveal>
          <div className="eyebrow">Delivery updates</div>
          <h2 id="tracking-title">Track your delivery</h2>
          <p>
            Enter the tracking number from your booking receipt. See your progress and follow your rider
            on the map once they start sharing.
          </p>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              lookup(number)
            }}
          >
            <label htmlFor="tracking-number">Tracking number</label>
            <div className="track-search">
              <ScanLine aria-hidden="true" />
              <input
                ref={search}
                id="tracking-number"
                value={number}
                required
                pattern=".*\S.*"
                placeholder="Enter your PR number"
                maxLength={50}
                spellCheck={false}
                autoCapitalize="characters"
                onChange={(event) => edit(event.target.value)}
              />
              {number && (
                <button
                  type="button"
                  className="clear-number"
                  onClick={() => {
                    edit('')
                    search.current.focus()
                  }}
                  aria-label="Clear tracking number"
                >
                  <X size={17} />
                </button>
              )}
              <button type="submit" className="btn" disabled={busy}>
                <Search aria-hidden="true" />
                Track
              </button>
            </div>
          </form>
          {result?.hasPayment && (
            <CustomerPayment
              key={result.number + String(result.final)}
              number={result.number}
              returning={returned?.number === result.number}
            />
          )}
          <p className="tracking-help">
            {result && !result.final ? (
              'Status updates every 30 seconds. The live map checks every 6 seconds.'
            ) : (
              <>
                Lost your number? <a href="#contact">Contact PhoenixRide</a>.
              </>
            )}
          </p>
        </div>
        <div className="route-panel" data-reveal>
          {result && !result.final ? (
            <LiveTracking key={result.number} number={result.number} reduced={reduced} publicPage />
          ) : (
            <div className="route-illustration">
              <Route step={result?.currentStep} reduced={reduced} />
              <span className="route-label">Delivery progress</span>
            </div>
          )}
          <div className="route-status" aria-live="polite" aria-atomic="true" aria-busy={busy}>
            <div key={result?.status}>
              <Shipment result={result} message={message} busy={busy} />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
