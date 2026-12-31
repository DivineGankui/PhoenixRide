import { lazy, Suspense, useEffect, useState } from 'react'
import { LocateFixed, LockKeyhole, MapPin, Radio, RefreshCw } from 'lucide-react'
import { post } from '../api.js'
import { distance } from './position.js'
import './live.css'

const RiderMap = lazy(() => import('./RiderMap.jsx'))

const messages = {
  checking: ['Checking location', 'Connecting to your delivery…'],
  waiting: ['Waiting for your rider', 'The map will appear when your rider shares a location.'],
  before_pickup: ['Live tracking', 'Your rider can share a location after pickup.'],
  closed: ['Tracking ended', 'Location sharing has ended for this delivery.'],
  private: [
    'Private rider location',
    'Sign in to the booking account or use the original guest browser.',
  ],
  offline: ['Reconnecting', 'Check your connection. We’ll try again shortly.'],
}

function useLocation(number) {
  const [point, set] = useState({ state: 'checking' })
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let controller, timer, expiry
    function cancel() {
      clearTimeout(timer)
      clearTimeout(expiry)
      controller?.abort()
    }
    async function poll() {
      controller = new AbortController()
      const { signal } = controller
      try {
        const started = performance.now()
        const next = await post('location', { number }, signal)
        if (signal.aborted) return
        clearTimeout(expiry)
        const elapsed = performance.now() - started
        const remaining = next.remaining * 1000 - elapsed
        if (next.state === 'live' && remaining > 0) {
          set({ ...next, received: Date.now(), age: next.age + elapsed / 1000 })
          expiry = setTimeout(() => set({ state: 'waiting' }), remaining)
        } else set(next.state === 'live' ? { state: 'waiting' } : next)
        if (next.state === 'closed') return
      } catch (e) {
        if (signal.aborted) return
        clearTimeout(expiry)
        if (e.status === 403) {
          set({ state: 'private' })
          return
        }
        set({ state: 'offline' })
      }
      timer = setTimeout(poll, 6000)
    }
    function resume() {
      cancel()
      set({ state: 'checking' })
      if (!document.hidden) poll()
    }
    resume()
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('pagehide', cancel)
    return () => {
      cancel()
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('pagehide', cancel)
    }
  }, [number, attempt])
  return [point, () => retry((x) => x + 1)]
}

function Freshness({ point }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const clock = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(clock)
  }, [])
  const age = Math.max(0, Math.floor(point.age + (Date.now() - point.received) / 1000))
  return (
    <div className="gps-meta">
      <span>
        <Radio size={15} /> {age < 3 ? 'Just updated' : 'Updated ' + age + 's ago'}
      </span>
      <span>
        <LocateFixed size={14} /> ±{distance(point.accuracy)}
      </span>
    </div>
  )
}

export default function LiveTracking({ number, reduced, publicPage = false }) {
  const [point, retry] = useLocation(number)
  const live = point.state === 'live'
  const locked = point.state === 'private'
  const Icon = locked ? LockKeyhole : MapPin
  const [title, description] = messages[point.state] || messages.checking
  return (
    <div className="gps-card">
      {live ? (
        <>
          <div className="gps-title">
            <strong>Rider location</strong>
            <span>
              <i /> Live
            </span>
          </div>
          <Suspense fallback={<div className="gps-loading">Opening map…</div>}>
            <RiderMap point={point} reduced={reduced} />
          </Suspense>
          <Freshness point={point} />
        </>
      ) : (
        <div className="gps-info" role="status">
          <span className="gps-icon">
            <Icon size={19} />
          </span>
          <div>
            <strong>{title}</strong>
            <span>{description}</span>
            {locked && publicPage && <a href="/customer/">Open my dashboard →</a>}
          </div>
          {['private', 'offline'].includes(point.state) && (
            <button type="button" aria-label="Retry live tracking" onClick={retry}>
              <RefreshCw size={17} />
            </button>
          )}
        </div>
      )}
    </div>
  )
}
