import CustomerCancel from '../cancellations/CustomerCancel.jsx'
import CustomerReview from '../reviews/CustomerReview.jsx'
import { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Copy,
  KeyRound,
  LayoutGrid,
  LoaderCircle,
  LogOut,
  MapPin,
  Motorbike,
  Package,
  PackageCheck,
  Plus,
  RefreshCw,
  Search,
  Star,
  Smartphone,
  UserRound,
  Wallet,
  X,
} from 'lucide-react'
import { useMotion } from '../useMotion.js'
import { money } from '../pricing/Fare.jsx'
import { initials } from '../dispatch/api.js'
import LiveTracking from '../live/LiveTracking.jsx'
import { CustomerPayment, states } from '../payments/Payment.jsx'
import '../styles/base.css'
import './customer.css'

const views = [
  ['overview', 'Overview', LayoutGrid],
  ['deliveries', 'Deliveries', Package],
  ['payments', 'Payments', Wallet],
]
const deliveryFilters = {
  active: 'Active deliveries',
  to_rate: 'Ready to rate',
  received: 'Request received',
  confirmed: 'Confirmed',
  picked_up: 'Picked up',
  in_transit: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}
const paymentFilters = {
  due: 'Payment due',
  paid: 'Paid',
  cash: 'Cash on delivery',
  momo: 'Mobile Money · Test',
  quote: 'Awaiting quote',
  review: 'Needs review',
  refunding: 'Refund in progress',
  refunded: 'Refunded',
}
const date = (stamp, time = false) =>
  new Date(stamp).toLocaleString('en-GB', {
    timeZone: 'Africa/Accra',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(time ? { hour: '2-digit', minute: '2-digit' } : {}),
  })
const base = { view: 'overview', q: '', page: '1', filter: '' }

async function send(path, body, signal) {
  const options = { signal, cache: 'no-store' }
  const token = await fetch('/api/csrf/', options)
  if (!token.ok) throw Error()
  const { token: csrf } = await token.json()
  const response = await fetch('/customer/' + path + '/', {
    ...options,
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf },
    body: JSON.stringify(body),
  })
  if (response.status === 401 || response.status === 403 || (path === 'logout' && response.ok)) {
    window.location.replace('/customer/login/')
    return null
  }
  if (!response.ok) {
    const error = Error()
    error.responseMessage = (await response.json().catch(() => null))?.error
    throw error
  }
  return response.json()
}

function CopyCode({ value, title }) {
  const [note, show] = useState('')
  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => show(''), 2400)
    return () => clearTimeout(timer)
  }, [note])
  return (
    <div className="copy">
      <code>{value}</code>
      <button
        className="round"
        aria-label={'Copy ' + title}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value)
            show('Copied')
          } catch {
            show('Select the code to copy it.')
          }
        }}
      >
        {note === 'Copied' ? <Check /> : <Copy />}
      </button>
      <small role="status">{note}</small>
    </div>
  )
}

function Drawer({ title, close, children }) {
  const dialog = useRef(null)
  useEffect(() => {
    const el = dialog.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="sheet">
        <header>
          <h2>{title}</h2>
          <button aria-label="Close panel" className="round" onClick={close}>
            <X />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
      </div>
    </dialog>
  )
}

function Account({ data, motion, signOut, loading, error }) {
  return (
    <>
      <div className="profile">
        <span className="avatar">{initials(data.name)}</span>
        <strong>{data.name}</strong>
      </div>
      <div className="link-help">
        <h3>Missing a delivery?</h3>
        <p>
          For an older or guest booking, give PhoenixRide dispatch your tracking number and the
          customer code below. Dispatch will verify the booking by phone before linking it.
        </p>
        <CopyCode value={data.code} title="customer code" />
        <a href="/#contact" className="text-link">
          Contact dispatch <ArrowUpRight />
        </a>
      </div>
      <a className="setting" href="/customer/password/">
        <KeyRound />
        Change password
        <ChevronRight />
      </a>
      <label className="setting">
        <UserRound />
        Reduce motion
        <input
          type="checkbox"
          checked={motion.reduced}
          onChange={motion.toggle}
          disabled={motion.systemReduced}
        />
      </label>
      <button className="setting logout" onClick={signOut} disabled={loading}>
        <LogOut />
        Sign out
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  )
}

function Tag({ state, children }) {
  return (
    <span className="tag" data-state={state}>
      {children}
    </span>
  )
}

function Delivery({ order, reduced, refresh, cancelled }) {
  const p = order.payment
  return (
    <>
      <div className="headline">
        <Tag state={order.status}>{order.label}</Tag>
        <strong>{order.type}</strong>
      </div>
      <CopyCode value={order.number} title="tracking number" />
      {!['delivered', 'cancelled'].includes(order.status) && (
        <LiveTracking key={order.number} number={order.number} reduced={reduced} />
      )}
      <CustomerReview key={'review-' + order.number} order={order} refresh={refresh} send={send} />
      <div className="stops">
        <div>
          <CircleDot />
          <span>
            <small>Pickup</small>
            {order.pickup}
          </span>
        </div>
        <div>
          <MapPin />
          <span>
            <small>Drop-off</small>
            {order.destination}
          </span>
        </div>
      </div>
      {p ? (
        <>
          <CustomerPayment
            key={order.number + p.state + (p.refund?.status || '')}
            number={order.number}
            initial={p}
          />
          {p.paidAt && (
            <div className="stamp">
              {p.method === 'momo' ? 'Test transaction' : 'Cash collection'} ·{' '}
              {date(p.paidAt, true)} GMT
            </div>
          )}
        </>
      ) : (
        <p>This booking predates payment records.</p>
      )}
      <CustomerCancel key={order.number + '-cancel'} order={order} send={send} done={cancelled} />
      <h3 className="events">Delivery timeline</h3>
      <ol>
        {order.events.map((event, i) => (
          <li key={i}>
            <Check />
            {event.label}
            {event.reason && ' · ' + event.reason}
            <time>{date(event.at, true)}</time>
          </li>
        ))}
      </ol>
    </>
  )
}

function Overview({ data, go, open }) {
  const stats = [
    ['Active deliveries', data.counts.active, Motorbike, 'deliveries', 'active'],
    ['Delivered', data.counts.delivered, PackageCheck, 'deliveries', 'delivered'],
    ['Payments due', data.counts.due, Wallet, 'payments', 'due'],
  ]
  const name = data.name.split(' ')[0]
  return (
    <>
      <div className="hero">
        <div>
          <h1>
            Welcome{data.counts.total ? ' back' : ''}, {name}!
          </h1>
          <p>
            {data.counts.active
              ? 'Track your deliveries and manage payments.'
              : 'Ready to send your next parcel?'}
          </p>
          <div className="actions">
            <Book />
            {data.featured && (
              <button className="text-link" onClick={() => open(data.featured)}>
                Track latest <ArrowRight />
              </button>
            )}
          </div>
        </div>
        <img src="/images/customer-parcel.svg" alt="" />
      </div>
      <div className="stats">
        {stats.map(([title, count, Icon, tab, filter], i) => (
          <button key={title} style={{ '--i': i }} onClick={() => go(tab, filter)}>
            <span className="tile">
              <Icon />
            </span>
            <span>
              {title}
              <b>{count}</b>
            </span>
            <ArrowUpRight />
          </button>
        ))}
      </div>
    </>
  )
}
function Book() {
  return (
    <a href="/#delivery" className="btn">
      <Plus size={19} />
      Book a delivery
    </a>
  )
}

function OrderRow({ row, payments, index, open }) {
  const p = row.payment
  const mobile = p?.method === 'momo'
  const Icon = payments
    ? mobile
      ? Smartphone
      : Banknote
    : row.status === 'delivered'
      ? PackageCheck
      : Package
  return (
    <button
      type="button"
      className="order"
      data-kind={row.status}
      style={{ '--i': Math.min(index, 5) }}
      onClick={() => open(row)}
    >
      <span className="tile">
        <Icon />
      </span>
      <span className="route">
        <strong title={row.pickup + ' → ' + row.destination}>
          <span>{row.pickup}</span>
          <ArrowRight />
          <span>{row.destination}</span>
        </strong>
        <small>{row.number}</small>
      </span>
      <span className="booked">
        {date(payments && p?.paidAt ? p.paidAt : row.created)}
        <small>{payments ? (p?.paidAt ? 'Payment recorded' : 'Booked') : row.type}</small>
      </span>
      <span className="state">
        {payments ? (
          <Tag state={p?.state}>{states[p?.state]}</Tag>
        ) : (
          <>
            <Tag state={row.status}>{row.label}</Tag>
            {(row.canReview || row.review) && (
              <span className="rv-prompt">
                <Star size={13} fill="currentColor" />
                {row.canReview ? 'Rate rider' : row.review.stars + '/5'}
              </span>
            )}
          </>
        )}
      </span>
      <span className="amount">
        {p?.amount ? money(p.amount) : p ? 'To quote' : '—'}
        <small>
          {p
            ? mobile
              ? payments
                ? 'MoMo · Test'
                : states[p.state] + ' · Test'
              : payments
                ? 'Cash on delivery'
                : states[p.state]
            : 'No payment record'}
        </small>
      </span>
      <ChevronRight />
    </button>
  )
}

function Dashboard() {
  const motion = useMotion()
  const [query, set] = useState(base)
  const [search, write] = useState('')
  const [data, save] = useState(null)
  const [problem, fail] = useState('')
  const [busy, loading] = useState(true)
  const [revision, bump] = useState(0)
  const [panel, open] = useState(null)
  const session = useRef(null)
  const [leaving, leave] = useState(false)
  const [logoutError, say] = useState('')
  const [notice, notify] = useState(location.hash === '#password-changed')
  const refresh = () => bump((n) => n + 1)
  const go = (view, filter = '') => {
    open(null)
    write('')
    set({ ...base, view, filter })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  const filter = (changes) => set((prev) => ({ ...prev, page: '1', ...changes }))
  useEffect(() => {
    if (!notice) return
    history.replaceState(null, '', '/customer/')
    const timer = setTimeout(() => notify(false), 4000)
    return () => clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    if (search === query.q) return
    const timer = setTimeout(() => filter({ q: search }), 280)
    return () => clearTimeout(timer)
  }, [search, query.q])
  useEffect(() => {
    const controller = new AbortController()
    loading(true)
    fail('')
    send('history', query, AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]))
      .then((next) => {
        if (controller.signal.aborted || !next) return
        if (session.current && session.current !== next.code) {
          window.location.replace('/customer/')
          return
        }
        session.current = next.code
        save({ ...next, query })
      })
      .catch(() => {
        if (!controller.signal.aborted)
          fail('Unable to load your history. Check your connection and try again.')
      })
      .finally(() => {
        if (!controller.signal.aborted) loading(false)
      })
    return () => controller.abort()
  }, [query, revision])
  useEffect(() => {
    const restore = (event) => {
      if (event.persisted) window.location.reload()
    }
    const recheck = () => {
      if (!document.hidden) refresh()
    }
    const timer = setInterval(recheck, 30000)
    window.addEventListener('pageshow', restore)
    document.addEventListener('visibilitychange', recheck)
    return () => {
      clearInterval(timer)
      window.removeEventListener('pageshow', restore)
      document.removeEventListener('visibilitychange', recheck)
    }
  }, [])
  async function signOut() {
    leave(true)
    try {
      await send('logout', {}, AbortSignal.timeout(10000))
    } catch {
      say('Sign out failed. Check your connection and try again.')
      leave(false)
    }
  }
  const overview = query.view === 'overview',
    payments = query.view === 'payments'
  const current = data?.query === query
  const filtered = query.filter || query.q
  const reset = () => go(query.view)
  return (
    <>
      <header className="top">
        <div className="container">
          <a className="brand" href="/">
            <span className="brand-symbol">
              <img src="/images/phoenixride-logo.png" alt="" />
            </span>
            <span>
              Phoenix<span>Ride</span>
            </span>
          </a>
          <nav aria-label="Customer dashboard">
            {views.map(([tab, title, Icon]) => (
              <button
                key={tab}
                aria-current={tab === query.view ? 'page' : undefined}
                onClick={() => go(tab)}
              >
                <Icon />
                {title}
              </button>
            ))}
          </nav>
          {data && (
            <button className="account" aria-label="My account" onClick={() => open('account')}>
              <span className="avatar">{initials(data.name)}</span>
              <span>{data.name}</span>
              <ChevronDown />
            </button>
          )}
        </div>
      </header>
      <main className="container">
        {notice && (
          <div role="status" className="notice">
            Password changed successfully.
          </div>
        )}
        {problem && (
          <div role="alert" className="notice">
            {problem}{' '}
            <button className="text-link" onClick={refresh}>
              Retry
            </button>
          </div>
        )}
        {!data && busy && (
          <div className="waiting" role="status">
            <LoaderCircle />
            Loading your deliveries…
          </div>
        )}
        {data && (
          <div className="screen" key={query.view}>
            {overview ? (
              <Overview data={data} go={go} open={open} />
            ) : (
              <div className="title">
                <h1>{payments ? 'Payments' : 'My deliveries'}</h1>
                <Book />
              </div>
            )}
            <section className="list" aria-busy={busy}>
              <header>
                <h2>
                  {overview
                    ? 'Recent deliveries'
                    : payments
                      ? 'Payment history'
                      : 'Delivery history'}
                </h2>
                <button
                  className={'round ' + (busy ? 'spin' : '')}
                  aria-label="Refresh history"
                  title="Refresh history"
                  disabled={busy}
                  onClick={refresh}
                >
                  <RefreshCw />
                </button>
                {overview && data.counts.total > 0 && (
                  <button className="text-link" onClick={() => go('deliveries')}>
                    View all <ArrowRight />
                  </button>
                )}
              </header>
              {!overview && (
                <div className="filters">
                  <label>
                    <Search />
                    <input
                      type="search"
                      maxLength={100}
                      aria-label="Search history"
                      value={search}
                      onChange={(e) => write(e.target.value)}
                      placeholder="Search route, service or tracking number"
                    />
                  </label>
                  <select
                    aria-label="Filter history"
                    value={query.filter}
                    onChange={(e) => filter({ filter: e.target.value })}
                  >
                    <option value="">{payments ? 'All payments' : 'All statuses'}</option>
                    {Object.entries(payments ? paymentFilters : deliveryFilters).map(
                      ([id, label]) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ),
                    )}
                  </select>
                </div>
              )}
              {current && data.rows.length > 0 && (
                <>
                  <div className="columns">
                    <span>Delivery route</span>
                    <span>{payments ? 'Date' : 'Booked'}</span>
                    <span>Status</span>
                    <span>{payments ? 'Amount' : 'Payment'}</span>
                  </div>
                  {data.rows.map((row, i) => (
                    <OrderRow
                      key={row.number}
                      row={row}
                      payments={payments}
                      index={i}
                      open={open}
                    />
                  ))}
                </>
              )}
              {!current && busy && (
                <div className="waiting">
                  <LoaderCircle />
                  Updating history…
                </div>
              )}
              {current && !data.rows.length && (
                <div className="empty">
                  <span className="tile">{payments ? <Wallet /> : <Package />}</span>
                  <h3>
                    {filtered
                      ? 'No matching records'
                      : payments
                        ? 'No payments yet'
                        : 'No deliveries yet'}
                  </h3>
                  <p>
                    {filtered
                      ? 'Try another search or clear your filters.'
                      : payments
                        ? 'Payment details appear after you book a delivery.'
                        : 'Deliveries you book while signed in will appear here.'}
                  </p>
                  {filtered ? (
                    <button className="text-link" onClick={reset}>
                      Clear filters
                    </button>
                  ) : (
                    <button className="text-link" onClick={() => open('account')}>
                      Link an older delivery <ArrowRight />
                    </button>
                  )}
                </div>
              )}
              {current && !overview && data.pages > 1 && (
                <div className="pager">
                  <button
                    className="round"
                    disabled={data.page <= 1}
                    aria-label="Previous page"
                    onClick={() => filter({ page: String(data.page - 1) })}
                  >
                    <ChevronLeft />
                  </button>
                  {data.page} / {data.pages}
                  <button
                    className="round"
                    disabled={data.page >= data.pages}
                    aria-label="Next page"
                    onClick={() => filter({ page: String(data.page + 1) })}
                  >
                    <ChevronRight />
                  </button>
                </div>
              )}
            </section>
            <footer>
              Times shown in Ghana local time (GMT)
              <button className="text-link" onClick={() => open('account')}>
                My account <ArrowUpRight />
              </button>
            </footer>
          </div>
        )}
      </main>
      {panel && (
        <Drawer
          title={panel === 'account' ? 'My account' : 'Delivery details'}
          close={() => {
            open(null)
            refresh()
          }}
        >
          {panel === 'account' ? (
            <Account
              data={data}
              motion={motion}
              signOut={signOut}
              loading={leaving}
              error={logoutError}
            />
          ) : (
            <Delivery
              refresh={refresh}
              cancelled={(result) => {
                open((current) => (current?.number === result.number ? result : current))
                save((old) => ({
                  ...old,
                  rows: old.rows.map((row) => (row.number === result.number ? result : row)),
                  featured: old.featured?.number === result.number ? null : old.featured,
                }))
                refresh()
              }}
              order={
                data?.rows.find((row) => row.number === panel.number) ||
                (data?.featured?.number === panel.number ? data.featured : panel)
              }
              reduced={motion.reduced}
            />
          )}
        </Drawer>
      )}
    </>
  )
}
createRoot(document.getElementById('root')).render(<Dashboard />)
