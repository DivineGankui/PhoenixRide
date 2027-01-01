import CancellationQueue from '../cancellations/Queue.jsx'
import ReviewQueue from '../reviews/ReviewQueue.jsx'
import Ledger from '../payments/Ledger.jsx'
import Pricing from '../pricing/Pricing.jsx'
import Inbox from '../notifications/Inbox.jsx'
import { ProofLibrary } from '../proof/Receipts.jsx'
import { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  RotateCcw,
  Star,
  LayoutDashboard,
  Calculator,
  Wallet,
  FileCheck2,
  Motorbike,
  Package,
  ChartColumn,
  History,
  PanelLeft,
  Menu,
  X,
  Globe,
  Settings,
  RefreshCw,
  Search,
  ChevronDown,
  Plus,
  LogOut,
  CalendarDays,
  CheckCircle2,
  LoaderCircle,
  SlidersHorizontal,
} from 'lucide-react'
import { useMotion } from '../useMotion.js'
import { request, displayTime, initials } from './api.js'
import { Orders, Details, NewDelivery } from './Orders.jsx'
import { Metrics, Reports } from './Reports.jsx'
import { Riders } from './Riders.jsx'
import './dispatch.css'
import './riders.css'

const sections = {
  overview: ['Dashboard', LayoutDashboard],
  deliveries: ['Deliveries', Package],
  riders: ['Riders', Motorbike],
  reviews: ['Reviews', Star],
  proof: ['Proof of delivery', FileCheck2],
  payments: ['Payments', Wallet],
  cancellations: ['Cancellations', RotateCcw],
  pricing: ['Pricing', Calculator],
  activity: ['Activity log', History],
  analytics: ['Analytics', ChartColumn],
}
const queues = {
  received: 'New requests',
  confirmed: 'Confirmed',
  picked_up: 'Picked up',
  in_transit: 'Out for delivery',
}
const defaults = { q: '', days: '', status: '', service: '', rider: '', open: '', page: 1 }
const compact = window.matchMedia('(max-width: 880px)')

function WorkspaceNav({ data, query, navigate, close }) {
  return (
    <>
      <div className="brand-row">
        <button
          className="wordmark"
          onClick={() => navigate('overview')}
          aria-label="PhoenixRide dashboard"
        >
          <span className="brand-icon">
            <img src="/images/phoenixride-logo.png" alt="" />
          </span>
          Phoenix<span>Ride</span>
        </button>
        <button className="icon-btn mobile" onClick={close} aria-label="Close navigation">
          <X />
        </button>
      </div>
      <nav>
        <h3>Workspace</h3>
        {Object.entries(sections)
          .filter(
            ([key]) =>
              (key !== 'riders' || data.user.seeRiders) &&
              (key !== 'reviews' || data.user.seeReviews) &&
              (key !== 'pricing' || data.user.canPrice),
          )
          .map(([section, [name, Icon]]) => (
            <button
              key={name}
              aria-current={section === query.section ? 'page' : undefined}
              onClick={() => navigate(section)}
            >
              <Icon />
              {name}
            </button>
          ))}
        <h3>Delivery queues</h3>
        {Object.entries(queues).map(([status, name]) => (
          <button
            key={status}
            className={'queue ' + status}
            aria-pressed={query.status === status}
            onClick={() => navigate('deliveries', { status })}
          >
            <i />
            {name}
            <span>{data.counts[status] || 0}</span>
          </button>
        ))}
      </nav>
      <div className="nav-end">
        <a href="/" target="_blank" rel="noreferrer">
          <Globe />
          View website
        </a>
        <a href="/admin/">
          <Settings />
          Django admin
        </a>
      </div>
    </>
  )
}

function Profile({ user, motion, notify }) {
  const ref = useRef(null)
  useEffect(() => {
    function outside(e) {
      if (!ref.current.contains(e.target)) ref.current.open = false
    }
    function escape(e) {
      if (e.key === 'Escape') ref.current.open = false
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [])
  return (
    <details ref={ref} className="profile">
      <summary aria-label="Account menu">
        <span className="initials">{initials(user.name)}</span>
        <span>
          <strong>{user.name}</strong>
          <small>{user.admin ? 'Administrator' : user.canEdit ? 'Dispatcher' : 'Staff'}</small>
        </span>
        <ChevronDown size={16} />
      </summary>
      <div className="account surface">
        <strong>{user.username}</strong>
        {motion.systemReduced ? (
          <span>Reduced motion enabled</span>
        ) : (
          <label>
            <input type="checkbox" checked={motion.reduced} onChange={motion.toggle} />
            Reduce motion
          </label>
        )}
        <a href="/admin/password_change/">Change password</a>
        <button onClick={() => request('logout/', {}).catch((err) => notify(err.message))}>
          <LogOut size={17} />
          Sign out
        </button>
      </div>
    </details>
  )
}

function Greeting({ data, create, openList }) {
  const hour = Number(displayTime(data.now, { hour: '2-digit', hourCycle: 'h23' }))
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const count = data.counts.received || 0
  return (
    <section className="greeting">
      <div className="welcome">
        <span>
          <CalendarDays size={15} />
          {displayTime(data.now, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}
        </span>
        <h2>
          {greeting}, {data.user.name.split(' ')[0]}
        </h2>
        <p>
          {count
            ? count + ' new ' + (count === 1 ? 'request needs' : 'requests need') + ' confirmation.'
            : 'You’re all caught up on new requests.'}
        </p>
        {data.user.canAdd ? (
          <button className="primary" onClick={create}>
            <Plus />
            New delivery
          </button>
        ) : (
          <button className="primary" onClick={() => openList('')}>
            View deliveries
          </button>
        )}
      </div>
      <div className="sky" aria-hidden="true">
        <svg viewBox="0 0 480 180" className="flight">
          <path
            d="M9 120C52 60 97 120 148 75S245 19 276 66S365 127 420 59"
            fill="none"
            stroke="#ffb785"
            strokeWidth="2"
            strokeDasharray="5 7"
            strokeLinecap="round"
          />
          <g className="pin">
            <path
              fill="#ff651c"
              d="M420 65C416 59 400 41 400 30a20 20 0 0 1 40 0c0 11-16 29-20 35Z"
            />
            <circle fill="white" cx="420" cy="30" r="7" />
          </g>
        </svg>
        <img src="/images/night-courier.svg" alt="" />
      </div>
    </section>
  )
}

function Select({ label, value, options, onChange }) {
  return (
    <div className="select">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {Object.entries(options)
          .sort(([a, labelA], [b, labelB]) => {
            const numericA = /^\d+$/.test(a)
            const numericB = /^\d+$/.test(b)
            if (label === 'Rider' && numericA && numericB) return labelA.localeCompare(labelB)
            return Number(numericA) - Number(numericB)
          })
          .map(([key, text]) => (
            <option key={key} value={key}>
              {text}
            </option>
          ))}
      </select>
      <ChevronDown size={16} />
    </div>
  )
}

function Dashboard() {
  const motion = useMotion()
  const [query, setQuery] = useState({ ...defaults, section: 'overview' })
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState('')
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [compactView, setCompactView] = useState(compact.matches)
  const [sidebar, setSidebar] = useState(!compact.matches)
  const [panel, setPanel] = useState(null)
  const [toast, notify] = useState('')
  const mobileNav = useRef(null)
  const search = useRef(null)

  function refresh(note) {
    if (note) notify(note)
    setRevision((n) => n + 1)
  }
  function navigate(section, overrides = {}) {
    setDraft(overrides.q || '')
    setQuery({ ...defaults, section, days: section === 'analytics' ? '7' : '', ...overrides })
    if (compactView) setSidebar(false)
    window.scrollTo(0, 0)
  }
  function filter(fields) {
    setQuery((old) => ({ ...old, page: 1, ...fields }))
    window.scrollTo(0, 0)
  }

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    request(
      'data/',
      { ...query, page: String(query.page) },
      AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
    )
      .then((next) => {
        if (!controller.signal.aborted) {
          setData({ ...next, forQuery: query })
          setError('')
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [query, revision])
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden && !panel && !document.querySelector('dialog[open]'))
        setRevision((n) => n + 1)
    }, 30000)
    return () => clearInterval(timer)
  }, [panel])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => notify(''), 3600)
    return () => clearTimeout(timer)
  }, [toast])
  useEffect(() => {
    if (draft === query.q || query.section === 'riders') return
    const timer = setTimeout(() => {
      if (
        ['activity', 'deliveries', 'proof', 'payments', 'reviews', 'cancellations'].includes(
          query.section,
        )
      )
        filter({ q: draft })
      else navigate('deliveries', { q: draft })
    }, 350)
    return () => clearTimeout(timer)
  }, [draft, query])
  useEffect(() => {
    function size() {
      setCompactView(compact.matches)
      setSidebar(!compact.matches)
    }
    function shortcut(e) {
      if (
        e.key === '/' &&
        !e.target.closest('input,textarea,select,dialog') &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        search.current?.focus()
      }
    }
    function restored(e) {
      if (e.persisted) window.location.reload()
    }
    window.addEventListener('pageshow', restored)
    compact.addEventListener('change', size)
    document.addEventListener('keydown', shortcut)
    return () => {
      compact.removeEventListener('change', size)
      document.removeEventListener('keydown', shortcut)
      window.removeEventListener('pageshow', restored)
    }
  }, [])
  useEffect(() => {
    if (!mobileNav.current) return
    if (sidebar) mobileNav.current.showModal()
    else mobileNav.current.close()
  }, [sidebar, compactView, !!data])

  if (!data)
    return (
      <main className="empty">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button className="primary" onClick={() => refresh()}>
              Try again
            </button>
          </>
        ) : (
          <LoaderCircle className="spin" />
        )}
      </main>
    )
  const { section, days, status, service, rider } = query
  const cancellations = section === 'cancellations'
  const reviews = section === 'reviews'
  const payments = section === 'payments'
  const pricing = section === 'pricing'
  const fleet = section === 'riders'
  const proof = section === 'proof'
  const overview = section === 'overview'
  const activity = section === 'activity'
  const report = section === 'analytics'
  const openList = (status, service = '') =>
    navigate('deliveries', { status, service, days: report ? days : '' })
  const filters = !!(draft || days || service || status || rider || query.open)
  const create = () => setPanel('create')
  const nav = (
    <WorkspaceNav data={data} query={query} navigate={navigate} close={() => setSidebar(false)} />
  )
  const title = sections[section][0]
  return (
    <div className="shell" data-expanded={sidebar && !compactView}>
      {compactView ? (
        <dialog
          ref={mobileNav}
          className="mobile-nav"
          aria-label="Navigation"
          onCancel={() => setSidebar(false)}
          onClick={(e) => {
            if (e.target === mobileNav.current) setSidebar(false)
          }}
        >
          <aside>{nav}</aside>
        </dialog>
      ) : (
        <aside inert={!sidebar}>{nav}</aside>
      )}
      <div className="workspace">
        <header>
          <button
            className="icon-btn"
            aria-label="Toggle navigation"
            aria-expanded={sidebar}
            onClick={() => setSidebar(!sidebar)}
          >
            {compactView ? <Menu /> : <PanelLeft />}
          </button>
          <h1>{title}</h1>
          <div className="search">
            <Search size={18} />
            <input
              ref={search}
              maxLength={100}
              placeholder={
                cancellations
                  ? 'Search cancellations…'
                  : reviews
                    ? 'Search reviews…'
                    : payments
                      ? 'Search payments…'
                      : proof
                        ? 'Search receipts…'
                        : fleet
                          ? 'Search riders…'
                          : 'Search deliveries…'
              }
              aria-label={
                cancellations
                  ? 'Search customer, tracking or refund reference'
                  : reviews
                    ? 'Search rider, review or tracking number'
                    : payments
                      ? 'Search tracking or Paystack reference'
                      : proof
                        ? 'Search recipient, tracking number, staff or location'
                        : fleet
                          ? 'Search rider name, phone, area or vehicle'
                          : 'Search tracking number, customer, phone or address'
              }
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setDraft('')
                if (!fleet && e.key === 'Enter') {
                  if (
                    cancellations ||
                    reviews ||
                    payments ||
                    activity ||
                    proof ||
                    section === 'deliveries'
                  )
                    filter({ q: draft })
                  else navigate('deliveries', { q: draft })
                }
              }}
            />
            {draft ? (
              <button aria-label="Clear search" onClick={() => setDraft('')}>
                <X size={16} />
              </button>
            ) : (
              <kbd>/</kbd>
            )}
          </div>
          <button
            className="icon-btn"
            title={'Refresh · ' + displayTime(data.now)}
            aria-label="Refresh"
            disabled={loading}
            onClick={() => refresh()}
          >
            <RefreshCw className={loading ? 'spin' : ''} />
          </button>
          <Inbox api={request} stamp={data.now} visit={(item) => setPanel(item.delivery)} />
          <Profile user={data.user} motion={motion} notify={notify} />
        </header>
        <main key={section}>
          {error && (
            <div role="alert">
              {error} <button onClick={() => refresh()}>Retry</button>
            </div>
          )}
          {!overview && !fleet && !pricing && !payments && !reviews && !cancellations && (
            <div className="tools">
              <h2 className="mobile">{title}</h2>
              {!report && <SlidersHorizontal size={19} />}
              {!activity && !report && !proof && (
                <>
                  <Select
                    label="Status"
                    value={status}
                    options={{ '': 'All statuses', active: 'In progress', ...data.labels }}
                    onChange={(status) => filter({ status })}
                  />
                  <Select
                    label="Service"
                    value={service}
                    options={{
                      '': 'All services',
                      ...Object.fromEntries(data.services.map((s) => [s, s])),
                    }}
                    onChange={(service) => filter({ service })}
                  />
                  {data.user.seeRiders && (
                    <Select
                      label="Rider"
                      value={rider}
                      options={{
                        '': 'All riders',
                        unassigned: 'Unassigned · open',
                        assigned: 'Assigned · open',
                        ...Object.fromEntries(
                          (data.riderOptions || []).map((r) => [
                            r.id,
                            r.name + (r.plate ? ' · ' + r.plate : ''),
                          ]),
                        ),
                      }}
                      onChange={(rider) => filter({ rider, open: '' })}
                    />
                  )}
                  {query.open && (
                    <button className="outline" onClick={() => filter({ open: '' })}>
                      Open only <X size={14} />
                    </button>
                  )}
                </>
              )}
              <Select
                label={proof ? 'Handover date' : activity ? 'Event date' : 'Booking date'}
                value={days}
                options={{
                  ...(!report && { '': 'All dates' }),
                  1: 'Today',
                  7: 'Last 7 days',
                  30: 'Last 30 days',
                }}
                onChange={(days) => filter({ days })}
              />
              {!report && filters && (
                <button className="text-button" onClick={() => navigate(section)}>
                  Reset
                </button>
              )}
              {section === 'deliveries' && data.user.canAdd && (
                <button className="primary" onClick={create}>
                  <Plus />
                  New delivery
                </button>
              )}
            </div>
          )}
          {data.forQuery !== query ? (
            !error && (
              <div className="empty">
                <LoaderCircle className="spin" />
              </div>
            )
          ) : (
            <>
              {overview && (
                <>
                  <Greeting data={data} create={create} openList={openList} />
                  <Metrics data={data} openList={openList} reduced={motion.reduced} />
                </>
              )}
              {cancellations ? (
                <CancellationQueue data={data} query={query} filter={filter} open={setPanel} />
              ) : reviews ? (
                <ReviewQueue
                  data={data}
                  query={query}
                  filter={filter}
                  refresh={refresh}
                  open={setPanel}
                />
              ) : payments ? (
                <Ledger data={data} query={query} filter={filter} open={setPanel} />
              ) : pricing ? (
                <Pricing data={data} refresh={refresh} />
              ) : proof ? (
                <ProofLibrary
                  data={data}
                  filtered={filters}
                  open={setPanel}
                  reset={() => navigate('proof')}
                  onPage={(page) => filter({ page })}
                />
              ) : fleet ? (
                <Riders
                  data={data}
                  search={draft}
                  navigate={navigate}
                  refresh={refresh}
                  clear={() => setDraft('')}
                />
              ) : report ? (
                <Reports data={data} period={days} openList={openList} />
              ) : (
                <Orders
                  data={data}
                  overview={overview}
                  activity={activity}
                  onOpen={setPanel}
                  filtered={filters}
                  onReset={() => navigate(section)}
                  onPage={(page) => filter({ page })}
                  onAll={() => openList('')}
                />
              )}
            </>
          )}
        </main>
      </div>
      {panel === 'create' ? (
        <NewDelivery
          data={data}
          close={() => setPanel(null)}
          created={(number) => {
            setPanel(null)
            navigate('deliveries', { q: number })
            notify('Delivery created · ' + number)
          }}
        />
      ) : (
        panel && <Details id={panel} data={data} close={() => setPanel(null)} refreshed={refresh} />
      )}
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={19} />
          {toast}
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<Dashboard />)
