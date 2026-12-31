import { useEffect, useState } from 'react'
import { Calculator, LoaderCircle, RefreshCw, ArrowRight, MessageCircle } from 'lucide-react'
import { post } from '../api.js'
import './fare.css'

const currency = new Intl.NumberFormat('en-GH', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
export const money = (amount) => 'GH₵ ' + currency.format(amount)

export function useFare({ pickup = '', destination = '', type = '' }) {
  const [areas, setAreas] = useState([])
  const [response, setResponse] = useState(null)
  const [revision, refresh] = useState(0)
  const start = pickup.trim()
  const end = destination.trim()
  const duplicate = start && start.toLowerCase() === end.toLowerCase()
  const ready = Boolean(start && end && type && !duplicate)
  const key = JSON.stringify([start, end, type, revision])

  useEffect(() => {
    const request = new AbortController()
    fetch('/api/areas/', { signal: request.signal, cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.areas)) setAreas(data.areas)
      })
      .catch(() => {}) // Address suggestions are optional. Free-text addresses still work.
    return () => request.abort()
  }, [revision])

  useEffect(() => {
    setResponse(null)
    if (!ready) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const { fare, momo, account, customerName } = await post(
          'fare',
          { pickup: start, destination: end, type },
          controller.signal,
        )
        if (!controller.signal.aborted) setResponse({ key, fare, momo, account, customerName })
      } catch (err) {
        if (!controller.signal.aborted) setResponse({ key, error: err.message })
      }
    }, 350)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [key, ready, start, end, type])
  // Never allow the prior route's amount to be submitted during the debounce.
  const current = response?.key === key ? response : null
  return {
    areas,
    duplicate,
    fare: current?.fare,
    account: current?.account,
    customerName: current?.customerName,
    momo: current?.momo && (!current.fare.total || Number(current.fare.total) >= 0.1),
    error: current?.error,
    loading: ready && !current,
    retry: () => refresh((n) => n + 1),
  }
}

export function AreaList({ areas }) {
  return (
    <datalist id="fare-areas">
      {areas.map((name) => (
        <option key={name} value={name} />
      ))}
    </datalist>
  )
}

function RouteMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 158 96" className="fare-mark" fill="none">
      <g stroke="#adc8ef" opacity=".17" strokeWidth="2">
        <path d="M0 2 91 95M17 100 122-4M1 44 48-3M41 57l44 44m18-94 64 64M73 119l87-87M15 83 0 69M129-4l45 45" />
        <path strokeWidth="6" d="M54-8l110 110M97 104l69-69M-5 79 88-12" />
      </g>
      <path
        className="fare-path"
        d="M21 72h43a11 11 0 0 0 0-22h-8a10 10 0 0 1 0-20h49l20 20"
        stroke="#ffb186"
        strokeWidth="2.4"
        strokeDasharray="4 6"
        strokeLinecap="round"
      />
      <circle cx="21" cy="72" r="10" fill="#fe6520" opacity=".25" />
      <circle cx="21" cy="72" r="5" fill="#fe6520" stroke="white" strokeWidth="2.5" />
      <ellipse cx="125" cy="52" rx="13" ry="4" fill="#ffa374" opacity=".4" />
      <g className="fare-pin">
        <path d="M108 27a17 17 0 1 1 34 0q0 9-17 25-17-16-17-25" fill="#ff6727" />
        <circle cx="125" cy="26" r="6" fill="white" />
      </g>
    </svg>
  )
}

// Keep the actual quote exact throughout the animation.
export function FareCard({ fare, loading, error, retry, duplicate, title = 'Fare calculator' }) {
  const manual = fare?.manual
  const caption = duplicate
    ? 'Use two different addresses.'
    : error ||
      (loading
        ? 'Calculating your fare…'
        : manual === 'service'
          ? 'Our team will quote this service after reviewing your request.'
          : manual === 'area'
            ? 'Include an area in each address or book for a manual quote.'
            : !fare
              ? 'Enter both areas and choose a delivery type.'
              : '')
  return (
    <div className="fare-card full" aria-live="polite" aria-atomic="true" aria-busy={!!loading}>
      <div className="fare-top">
        <RouteMark />
        <div className="fare-kicker">
          {loading ? (
            <LoaderCircle size={17} className="fare-loading" />
          ) : manual ? (
            <MessageCircle size={17} />
          ) : (
            <Calculator size={17} />
          )}
          {fare ? 'Estimated fare' : title}
          {fare?.sample && !manual && <span>Sample rates</span>}
        </div>
        {fare && (
          <strong className="fare-total" key={fare.total || manual}>
            {manual ? 'Quote on request' : money(fare.total)}
          </strong>
        )}
        {caption && <div className="fare-hint">{caption}</div>}
        {error && retry && (
          <button className="fare-retry" type="button" onClick={retry}>
            <RefreshCw size={14} />
            Retry
          </button>
        )}
      </div>
      {fare?.total && (
        <div className="fare-detail" key={fare.origin + fare.destination + fare.total}>
          <div className="fare-locations">
            <span>{fare.origin}</span>
            <ArrowRight size={15} />
            <span>{fare.destination}</span>
          </div>
          <div>
            Service fee <b>{money(fare.base)}</b>
          </div>
          <div>
            Route fee · {fare.fromZone} to {fare.toZone} <b>{money(fare.route)}</b>
          </div>
        </div>
      )}
    </div>
  )
}
