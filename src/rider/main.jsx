import RiderRating from '../reviews/RiderRating.jsx'
import { useSharing, ShareJob, SharingBar } from '../live/Sharing.jsx'
import { Summary } from '../payments/Payment.jsx'
import Inbox from '../notifications/Inbox.jsx'
import Handover from '../proof/Handover.jsx'
import { useState, useEffect, useRef, useCallback } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  Check,
  ChevronDown,
  CircleDot,
  History,
  KeyRound,
  LoaderCircle,
  LogOut,
  MapPin,
  Motorbike,
  Navigation,
  Package,
  PackageCheck,
  Phone,
  RefreshCw,
  Search,
  Truck,
  User,
  X,
} from 'lucide-react'
import { useMotion } from '../useMotion.js'
import { initials, displayTime } from '../dispatch/api.js'
import { Dialog, Badge } from '../dispatch/Panel.jsx'
import { actions, openJob, visibleJobs, progressBody } from './jobs.js'
import '../dispatch/dispatch.css'
import './rider.css'

async function call(path, body, signal = AbortSignal.timeout(20000)) {
  const options = { cache: 'no-store', signal }
  if (body) {
    const csrf = await fetch('/rider/csrf/', options)
    if (!csrf.ok) throw Error('Connection failed. Please try again.')
    const { token } = await csrf.json()
    options.method = 'POST'
    options.headers = { 'X-CSRFToken': token, 'Content-Type': 'application/json' }
    options.body = JSON.stringify(body)
  }
  const result = await fetch('/rider/' + path, options)
  if ([401, 403].includes(result.status) || path === 'logout/') {
    window.location.replace('/rider/')
    throw Error('Please sign in again.')
  }
  const data = await result.json().catch(() => null)
  if (!result.ok || !data)
    throw Error(data?.error || 'Could not load deliveries. Please try again.')
  return data
}

function TopBar({ data, history, move, motion, refresh, loading, onError, visit }) {
  const account = useRef(null)
  useEffect(() => {
    function hide(event) {
      if (
        event.key === 'Escape' ||
        (event.type === 'pointerdown' && !account.current.contains(event.target))
      )
        account.current.open = false
    }
    document.addEventListener('keydown', hide)
    document.addEventListener('pointerdown', hide)
    return () => {
      document.removeEventListener('keydown', hide)
      document.removeEventListener('pointerdown', hide)
    }
  }, [])
  return (
    <div className="portal-bar">
      <header>
        <button
          className="wordmark"
          onClick={() => move(false)}
          aria-label="PhoenixRide rider home"
        >
          <span className="brand-icon">
            <img alt="" src="/images/phoenixride-logo.png" />
          </span>
          Phoenix<span>Ride</span>
        </button>
        <div className="job-nav">
          <button aria-pressed={!history} onClick={() => move(false)}>
            <Package />
            My deliveries
          </button>
          <button aria-pressed={history} onClick={() => move(true)}>
            <History />
            History
          </button>
        </div>
        <button
          className="icon-btn"
          title={'Last updated ' + displayTime(data.now)}
          aria-label="Refresh deliveries"
          onClick={refresh}
          disabled={loading}
        >
          <RefreshCw className={loading ? 'spin' : ''} />
        </button>
        <Inbox api={call} stamp={data.now} visit={visit} rider />
        <details className="profile" ref={account}>
          <summary aria-label="Rider account">
            <span className="initials">{initials(data.profile.name)}</span>
            <span>
              <strong>{data.profile.name}</strong>
              <small>Rider</small>
            </span>
            <ChevronDown size={16} />
          </summary>
          <div className="account surface">
            <strong>{data.profile.name}</strong>
            {!motion.systemReduced && (
              <label>
                <input type="checkbox" checked={motion.reduced} onChange={motion.toggle} />
                Reduce motion
              </label>
            )}
            <a href="/rider/password/">
              <KeyRound size={16} />
              Change password
            </a>
            <button onClick={() => call('logout/', {}).catch((e) => onError(e.message))}>
              <LogOut size={16} />
              Sign out
            </button>
          </div>
        </details>
      </header>
    </div>
  )
}

function Overview({ data }) {
  const { profile: r, active } = data
  const hour = Number(displayTime(data.now, { hour: '2-digit', hourCycle: 'h23' }))
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const stats = [
    [Package, 'Active jobs', active.length, 'orange'],
    [
      MapPin,
      'Awaiting pickup',
      active.filter((j) => ['received', 'confirmed'].includes(j.status)).length,
      'amber',
    ],
    [Truck, 'Out for delivery', active.filter((j) => j.status === 'in_transit').length, 'blue'],
    [PackageCheck, 'Delivered today', data.today, 'green'],
  ]
  return (
    <section className="surface overview">
      <div className="greeting">
        <div className="welcome">
          <span className={'duty ' + (r.onDuty ? 'on' : '')}>
            <i />
            {r.onDuty ? 'On duty' : 'Off duty'}
          </span>
          <h1>
            {greeting}, {r.name.split(' ')[0]}
          </h1>
          <p>
            <Motorbike size={18} />
            {[r.vehicle, r.plate, r.area].filter(Boolean).join('  ·  ')}
          </p>
        </div>
        <div className="sky" aria-hidden="true">
          <svg className="flight" viewBox="0 0 480 180" fill="none">
            <path
              d="M45 98Q114 29 171 66T301 54T411 55"
              stroke="#ffb076"
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="5 7"
            />
            <g className="pin">
              <path fill="#ff691f" d="M411 62Q391 40 391 29A20 20 0 1 1 431 29Q431 40 411 62" />
              <circle cx="411" cy="29" r="7" fill="white" />
            </g>
          </svg>
          <img src="/images/night-courier.svg" alt="" />
        </div>
      </div>
      <div className="ride-counts">
        {stats.map(([Icon, name, count, color]) => (
          <div className={color} key={name}>
            <span className="metric-icon">
              <Icon size={20} />
            </span>
            <div>
              <small>{name}</small>
              <b key={count}>{count}</b>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function Stops({ job, links = false }) {
  return (
    <div className="stops">
      {[
        [CircleDot, 'Pickup', job.pickup],
        [MapPin, 'Drop-off', job.destination],
      ].map(([Icon, label, place]) => (
        <div key={label}>
          <Icon size={18} />
          <span>
            <small>{label}</small>
            {place}
          </span>
          {links && (
            <a
              className="icon-btn"
              href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(place)}
              target="_blank"
              rel="noreferrer"
              title={'Open ' + label + ' in Google Maps'}
              aria-label={'Open ' + label + ' in Google Maps'}
            >
              <Navigation />
            </a>
          )}
        </div>
      ))}
    </div>
  )
}

function JobCard({ job, data, open, index, sharing }) {
  return (
    <article className="surface job" style={{ '--delay': Math.min(index, 6) * 55 + 'ms' }}>
      <div className="job-head">
        <strong>{job.type}</strong>
        <Badge labels={data.labels} status={job.status} />
      </div>
      <small className="waybill">{job.number}</small>
      <Summary payment={job.payment} />
      <Stops job={job} />
      <ShareJob job={job} sharing={sharing} onDuty={data.profile.onDuty} />
      <div className="job-buttons">
        <button className="outline" onClick={() => open(false)}>
          Details
        </button>
        <button className="primary" onClick={() => open(true)}>
          {actions[job.status]}
          <ArrowRight />
        </button>
      </div>
    </article>
  )
}

function JobDialog({ job, data, review, close, done }) {
  const [confirm, setConfirm] = useState(review)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const next = progressBody(job, data.stages)
  if (confirm && next.status === 'delivered')
    return (
      <Handover
        order={job}
        close={close}
        back={() => setConfirm(false)}
        submit={async (proof) => {
          const result = await call('jobs/' + job.id + '/status/', { ...next, ...proof })
          done('Proof saved · ' + result.number)
        }}
      />
    )
  async function save() {
    if (busy) return
    setBusy(true)
    try {
      const result = await call('jobs/' + job.id + '/status/', next)
      done(data.labels[result.status] + ' · ' + result.number)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <Dialog title={confirm ? 'Confirm update' : 'Delivery details'} close={close} busy={busy}>
      <div className="drawer-scroll job-detail">
        <Badge labels={data.labels} status={job.status} />
        <h3>{job.type}</h3>
        <small className="waybill">{job.number}</small>
        <Summary payment={job.payment} />
        <Stops job={job} links />
        <div className="person">
          <span className="initials">
            <User size={19} />
          </span>
          <div>
            <strong>{job.name}</strong>
            <a href={'tel:' + job.phone}>{job.phone}</a>
          </div>
          <a href={'tel:' + job.phone} className="icon-btn" aria-label="Call customer">
            <Phone />
          </a>
        </div>
        <dl>
          <div>
            <dt>Booked</dt>
            <dd>{displayTime(job.created_at)}</dd>
          </div>
          {job.package && (
            <div>
              <dt>Package</dt>
              <dd>{job.package}</dd>
            </div>
          )}
          {job.notes && (
            <div>
              <dt>Notes</dt>
              <dd>{job.notes}</dd>
            </div>
          )}
        </dl>
        <ol className="ride-steps">
          {data.stages.map((stage, i) => (
            <li key={stage} className={i <= data.stages.indexOf(job.status) ? 'passed' : ''}>
              <i />
              {data.labels[stage]}
            </li>
          ))}
        </ol>
      </div>
      <div className="drawer-bottom">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button className="primary" onClick={close}>
              Refresh jobs
            </button>
          </>
        ) : confirm ? (
          <div className="confirm">
            <strong>Change status to “{data.labels[next.status]}”?</strong>
            <p>The customer and dispatch will see this update.</p>
            <div className="actions">
              <button disabled={busy} className="outline" onClick={() => setConfirm(false)}>
                Go back
              </button>
              <button disabled={busy} className="primary" onClick={save}>
                {busy ? <LoaderCircle className="spin" /> : <Check />}Save status
              </button>
            </div>
          </div>
        ) : (
          <button className="primary" onClick={() => setConfirm(true)}>
            {actions[job.status]}
            <ArrowRight />
          </button>
        )}
      </div>
    </Dialog>
  )
}

function Portal() {
  const motion = useMotion()
  const [data, setData] = useState(null)
  const sharing = useSharing(data)
  const [loading, setLoading] = useState(false)
  const [history, setHistory] = useState(false)
  const [query, search] = useState('')
  const [filter, setFilter] = useState('')
  const [panel, show] = useState(null)
  const [error, setError] = useState('')
  const [toast, notify] = useState('')
  const current = useRef(null)
  const refresh = useCallback(async () => {
    current.current?.abort()
    const controller = new AbortController()
    current.current = controller
    setLoading(true)
    try {
      const next = await call(
        'jobs/',
        null,
        AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
      )
      if (controller.signal.aborted) return
      setData(next)
      setError('')
      return next
    } catch (e) {
      if (!controller.signal.aborted) {
        setData(null)
        show(null)
        setError(e.message)
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [])
  useEffect(() => {
    refresh()
    const update = () => {
      if (!document.hidden) refresh()
    }
    const restored = (e) => {
      if (e.persisted) window.location.reload()
    }
    const timer = setInterval(update, 30000)
    window.addEventListener('pageshow', restored)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      current.current?.abort()
      window.removeEventListener('pageshow', restored)
      document.removeEventListener('visibilitychange', update)
    }
  }, [refresh])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => notify(''), 4200)
    return () => clearTimeout(timer)
  }, [toast])
  function move(toHistory) {
    setHistory(toHistory)
    setFilter('')
    search('')
    window.scrollTo(0, 0)
  }
  async function visit(item) {
    const updated = await refresh()
    if (!updated) return
    const row = updated.active.find(
      (job) => job.id === item.delivery && job.assignment_version === item.version,
    )
    if (!row) return notify('Assignment changed. Check your latest jobs.')
    move(false)
    show({ id: row.id, review: false, status: row.status, version: row.assignment_version })
  }
  function close() {
    show(null)
    refresh()
  }
  function done(note) {
    show(null)
    setFilter('')
    search('')
    notify(note)
    refresh()
  }
  const job = openJob(data?.active || [], panel)
  useEffect(() => {
    if (panel && !job) {
      show(null)
      notify('Assignment changed. Check your latest jobs.')
    }
  }, [panel, job])
  if (!data)
    return (
      <main className="empty">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button className="primary" onClick={refresh}>
              Try again
            </button>
          </>
        ) : (
          <LoaderCircle className="spin" />
        )}
      </main>
    )
  const rows = history ? data.history : data.active
  const visible = visibleJobs(rows, filter, query)
  return (
    <>
      <TopBar {...{ data, history, move, motion, refresh, loading, visit }} onError={setError} />
      <main>
        {error && <p role="alert">{error}</p>}
        <Overview data={data} />
        <RiderRating ratings={data.ratings} />
        <SharingBar sharing={sharing} />
        <div className="job-toolbar">
          <h2>
            {history ? 'Recent history' : 'My deliveries'} <span>{visible.length}</span>
          </h2>
          <div className="search">
            <Search size={17} />
            <input
              value={query}
              onChange={(e) => search(e.target.value)}
              placeholder={history ? 'Search tracking number…' : 'Search deliveries…'}
              aria-label="Search jobs"
            />
            {query && (
              <button aria-label="Clear search" onClick={() => search('')}>
                <X size={16} />
              </button>
            )}
          </div>
          <div className="select">
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="">All statuses</option>
              {(history ? ['delivered', 'cancelled'] : Object.keys(actions)).map((key) => (
                <option key={key} value={key}>
                  {data.labels[key]}
                </option>
              ))}
            </select>
            <ChevronDown size={16} />
          </div>
        </div>
        {!visible.length ? (
          <section className="surface empty">
            <PackageCheck size={40} />
            <h3>
              {filter || query
                ? 'No matching deliveries'
                : history
                  ? 'No past deliveries'
                  : 'No active deliveries'}
            </h3>
            {filter || query ? (
              <button className="text-button" onClick={() => move(history)}>
                Clear filters
              </button>
            ) : (
              <p>
                {history
                  ? 'Closed jobs will appear here.'
                  : 'New assignments will appear here automatically.'}
              </p>
            )}
          </section>
        ) : history ? (
          <section className="surface receipts">
            <p>Up to 30 recent closed deliveries</p>
            {visible.map((row) => (
              <article key={row.number}>
                <div>
                  <strong>{row.type}</strong>
                  <small>{row.number}</small>
                </div>
                <span>{displayTime(row.updated_at)}</span>
                <Badge status={row.status} labels={data.labels} />
              </article>
            ))}
          </section>
        ) : (
          <section className="jobs">
            {visible.map((row, i) => (
              <JobCard
                sharing={sharing}
                key={row.number + row.status}
                job={row}
                data={data}
                index={i}
                open={(review) =>
                  show({ id: row.id, review, status: row.status, version: row.assignment_version })
                }
              />
            ))}
          </section>
        )}
      </main>
      {job && <JobDialog {...{ job, data, close, done }} review={panel.review} />}
      {toast && (
        <div className="toast" role="status">
          <Check />
          {toast}
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')).render(<Portal />)
