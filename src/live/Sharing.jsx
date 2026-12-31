import { useEffect, useRef, useState } from 'react'
import { LocateFixed, Radio, Square } from 'lucide-react'
import { canShare, distance, getFix, positionFields } from './position.js'
import './live.css'

// Keep the sharing control above the list so search, history and filters cannot hide it.
export function useSharing(data) {
  const active = useRef(null)
  const [state, set] = useState(null)
  const [error, warn] = useState(null)

  function stop(message = '') {
    const run = active.current
    if (!run) return
    active.current = null
    clearTimeout(run.timer)
    clearTimeout(run.expiry)
    run.controller.abort()
    set(null)
    warn(message ? { id: run.job.id, message } : null)
    if (run.share) {
      // The last point will also expire if the browser is already offline.
      run.post('stop').catch(() =>
        warn({
          id: run.job.id,
          message: 'Stopped on this device. The last position expires within a minute.',
        }),
      )
    }
  }

  useEffect(() => {
    const end = () => stop()
    window.addEventListener('pagehide', end)
    return () => {
      window.removeEventListener('pagehide', end)
      end()
    }
  }, [])

  useEffect(() => {
    const job = active.current?.job
    if (
      job &&
      (!data?.profile.onDuty ||
        !data.active.some(
          (row) =>
            row.id === job.id && row.assignment_version === job.assignment_version && canShare(row),
        ))
    )
      stop()
  }, [data])

  async function start(job) {
    if (active.current) return
    warn(null)
    if (!window.isSecureContext || !navigator.geolocation) {
      warn({
        id: job.id,
        message: 'Location needs an HTTPS site or localhost and a supported browser.',
      })
      return
    }
    const run = { job, controller: new AbortController() }
    active.current = run
    set({ job, label: 'Finding your location…' })
    const current = () => active.current === run
    const signal = () => AbortSignal.any([run.controller.signal, AbortSignal.timeout(12000)])
    try {
      const fix = await getFix()
      if (!current()) return
      const csrf = await fetch('/rider/csrf/', { cache: 'no-store', signal: signal() })
      const { token } = await csrf.json()
      if (!current()) return
      run.post = async (action, fields = {}) => {
        const response = await fetch('/rider/jobs/' + job.id + '/location/', {
          method: 'POST',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json', 'X-CSRFToken': token },
          body: JSON.stringify({
            action,
            version: String(job.assignment_version),
            share: run.share,
            ...fields,
          }),
          ...(action === 'stop' ? { keepalive: true } : { signal: signal() }),
        })
        const result = await response.json().catch(() => null)
        if (!response.ok || !result)
          throw Error(result?.error || 'Refresh your jobs and try again.')
        return result
      }
      const result = await run.post('start')
      if (!current()) return
      run.share = result.share
      async function update(position) {
        try {
          const next = position || (await getFix())
          if (!current()) return
          const fields = positionFields(next)
          await run.post('update', fields)
          if (!current()) return
          // Some phones suspend GPS when the page is hidden or the screen locks.
          clearTimeout(run.expiry)
          run.expiry = setTimeout(
            () => {
              if (current())
                stop('No recent GPS update. Keep this page visible and start sharing again.')
            },
            50000 - Number(fields.age) * 1000,
          )
          set({ job, label: 'Sharing live · ±' + distance(next.coords.accuracy) })
          run.timer = setTimeout(update, 10000)
        } catch (e) {
          if (current()) stop(e.message || 'Location sharing interrupted. Try again.')
        }
      }
      await update(fix)
    } catch (e) {
      if (current()) stop(e.message || 'Could not start sharing. Try again.')
    }
  }
  return { state, error, start, stop }
}

export function SharingBar({ sharing }) {
  const { state, stop } = sharing
  if (!state) return null
  return (
    <div className="gps-share-bar">
      <span className="gps-icon">
        <Radio size={21} />
      </span>
      <div>
        <strong role="status">{state.label}</strong>
        <span>{state.job.destination} · Keep this page open and visible.</span>
      </div>
      <button type="button" onClick={() => stop()}>
        <Square size={13} fill="currentColor" /> Stop
      </button>
    </div>
  )
}

export function ShareJob({ job, sharing, onDuty }) {
  if (!canShare(job)) return null
  const { state, start, error } = sharing
  const selected = state?.job.id === job.id
  return (
    <div className="gps-opt">
      {selected ? (
        <button type="button" onClick={() => sharing.stop()}>
          <Square size={13} fill="currentColor" /> Stop sharing
        </button>
      ) : (
        <button type="button" disabled={!onDuty || !!state} onClick={() => start(job)}>
          <LocateFixed size={18} /> Share live location
        </button>
      )}
      <span>
        {!onDuty
          ? 'Go on duty to share.'
          : selected
            ? state.label
            : state
              ? 'Stop sharing your other delivery first.'
              : 'Only this booking’s customer can see your position. Stop at any time.'}
      </span>
      {error?.id === job.id && <span role="alert">{error.message}</span>}
    </div>
  )
}
