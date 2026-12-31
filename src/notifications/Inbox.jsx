import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Bell,
  BellRing,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleX,
  Inbox as Tray,
  LoaderCircle,
  Motorbike,
  PackageCheck,
  PackagePlus,
  RefreshCw,
  X,
} from 'lucide-react'
import { displayTime } from '../dispatch/api.js'
import './inbox.css'

const kinds = {
  received: [PackagePlus, 'New delivery request'],
  delivered: [PackageCheck, 'Delivery completed'],
  cancelled: [CircleX, 'Delivery cancelled'],
  assigned: [Motorbike, 'New assignment'],
}

function when(time) {
  const minutes = Math.floor((Date.now() - Date.parse(time)) / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return minutes + ' min ago'
  if (minutes < 1440) return Math.floor(minutes / 60) + ' hr ago'
  return displayTime(time, { day: 'numeric', month: 'short', year: 'numeric' })
}

function Notice({ item, index, disabled, visit, mark }) {
  const [Icon, title] = kinds[item.kind]
  return (
    <li className="pr-note" data-new={!item.read} style={{ '--i': Math.min(index, 5) }}>
      <button className="pr-visit" disabled={disabled} onClick={visit}>
        <span className={'pr-symbol pr-' + item.kind}>
          <Icon size={19} />
        </span>
        <span className="pr-text">
          <strong>{title}</strong>
          <span>{item.service}</span>
          <span className="pr-code">{item.number}</span>
          <time dateTime={item.time} title={displayTime(item.time) + ' GMT'}>
            {when(item.time)}
          </time>
        </span>
      </button>
      {!item.read ? (
        <button
          className="pr-read"
          onClick={mark}
          disabled={disabled}
          title="Mark as read"
          aria-label={'Mark ' + title + ' ' + item.number + ' as read'}
        >
          <span />
          <CircleCheck size={17} />
        </button>
      ) : (
        <ChevronRight className="pr-arrow" size={16} aria-hidden="true" />
      )}
    </li>
  )
}

// Both portals use the existing authenticated API clients and refresh cycle.
export default function Inbox({ api, stamp, visit, rider = false }) {
  const [open, setOpen] = useState(false)
  const [feed, setFeed] = useState(null)
  const [onlyNew, setOnlyNew] = useState(false)
  const [page, setPage] = useState(1)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [arrival, setArrival] = useState(false)
  const root = useRef(null)
  const bell = useRef(null)
  const list = useRef(null)
  const current = useRef(null)
  const writing = useRef(false)
  const latest = useRef(null)
  const session = useRef(0)
  const count = feed?.unread || 0

  function close(restore = false) {
    session.current += 1
    setOpen(false)
    if (restore) bell.current?.focus()
  }

  const load = useCallback(
    async (action = null) => {
      if (writing.current) return
      current.current?.abort()
      const controller = new AbortController()
      current.current = controller
      writing.current = !!action
      const params = open ? 'page=' + page + '&filter=' + (onlyNew ? 'unread' : 'all') : 'summary=1'
      if (action) setBusy(true)
      try {
        const result = await api(
          'notifications/?' + params,
          action,
          AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
        )
        if (controller.signal.aborted) return
        if (!open && latest.current !== null && result.newest > latest.current && result.unread) {
          setArrival(true)
        }
        latest.current = result.newest
        setFeed(result)
        setError('')
        if (result.page && result.page !== page) setPage(result.page)
        return true
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message || 'Could not update notifications.')
      } finally {
        if (action) {
          writing.current = false
          if (!controller.signal.aborted) setBusy(false)
        }
      }
    },
    [api, open, page, onlyNew],
  )

  useEffect(() => {
    load()
  }, [load, stamp])
  useEffect(() => () => current.current?.abort(), [])
  useEffect(() => {
    if (!arrival) return
    const timer = setTimeout(() => setArrival(false), 4500)
    return () => clearTimeout(timer)
  }, [arrival])
  useEffect(() => {
    if (!open) return
    function outside(e) {
      if (!root.current?.contains(e.target)) close()
    }
    function escape(e) {
      if (e.key === 'Escape') close(true)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  function change(nextPage, filter) {
    if (busy || (page === nextPage && onlyNew === filter)) return
    setFeed((old) => ({ ...old, items: null }))
    setPage(nextPage)
    setOnlyNew(filter)
    if (list.current) list.current.scrollTop = 0
  }
  function toggle() {
    if (open) return close()
    if (writing.current) return
    setArrival(false)
    setFeed((old) => ({ ...old, items: null }))
    setOnlyNew(false)
    setPage(1)
    setOpen(true)
  }
  async function follow(item) {
    const opened = session.current
    // Revalidate access even for a previously read job.
    if (await load({ read: String(item.id) })) {
      if (session.current !== opened || !root.current) return
      close(true)
      visit(item)
    }
  }

  return (
    <div ref={root} className="pr-alerts">
      <button
        ref={bell}
        className="icon-btn pr-bell"
        onClick={toggle}
        aria-label={'Notifications, ' + count + ' unread'}
        aria-expanded={open}
        aria-controls={open ? 'pr-inbox' : undefined}
        title="Notifications"
      >
        <Bell key={feed?.newest} size={20} />
        {count > 0 && <b key={count}>{count > 99 ? '99+' : count}</b>}
        {error && <i aria-label="Refresh failed" />}
      </button>
      {arrival && !open && count > 0 && (
        <button className="pr-arrival" onClick={toggle}>
          <BellRing size={17} />
          <span role="status">{rider ? 'New assignment' : 'New delivery activity'}</span>
          <ChevronRight size={15} />
        </button>
      )}
      {open && (
        <section id="pr-inbox" className="pr-inbox" aria-label="Notifications">
          <div className="pr-inbox-title">
            <h2>Notifications</h2>
            <span aria-live="polite">{count} unread</span>
            <button
              className="icon-btn"
              onClick={() => close(true)}
              aria-label="Close notifications"
            >
              <X size={18} />
            </button>
          </div>
          <div className="pr-filters">
            <button aria-pressed={!onlyNew} onClick={() => change(1, false)}>
              All
            </button>
            <button aria-pressed={onlyNew} onClick={() => change(1, true)}>
              Unread
            </button>
            <button
              className="pr-clear"
              disabled={busy || !count || !feed?.items || !!error}
              onClick={() => load({ through: String(feed.newest) })}
            >
              <CheckCheck size={16} />
              Mark all as read
            </button>
          </div>
          {error ? (
            <div className="pr-state" role="alert">
              {error}
              <button className="text-button" onClick={() => load()}>
                <RefreshCw size={15} />
                Refresh
              </button>
            </div>
          ) : !feed?.items ? (
            <div className="pr-state" role="status">
              <LoaderCircle className="spin" />
              Loading notifications…
            </div>
          ) : !feed.items.length ? (
            <div className="pr-state">
              <span className="pr-symbol pr-delivered">{onlyNew ? <CheckCheck /> : <Tray />}</span>
              <strong>{onlyNew ? 'You’re all caught up' : 'No notifications yet'}</strong>
              {onlyNew
                ? 'You have no unread notifications.'
                : rider
                  ? 'New assignments will appear here.'
                  : 'New bookings and delivery updates will appear here.'}
            </div>
          ) : (
            <ul ref={list} aria-busy={busy}>
              {feed.items.map((item, i) => (
                <Notice
                  key={item.id}
                  item={item}
                  index={i}
                  disabled={busy}
                  visit={() => follow(item)}
                  mark={() => load({ read: String(item.id) })}
                />
              ))}
            </ul>
          )}
          <div className="pr-inbox-foot">
            {feed?.pages > 1 ? (
              <>
                <button
                  className="icon-btn"
                  aria-label="Previous notifications"
                  disabled={busy || page <= 1}
                  onClick={() => change(page - 1, onlyNew)}
                >
                  <ChevronLeft />
                </button>
                <span>
                  Page {page} of {feed.pages}
                </span>
                <button
                  className="icon-btn"
                  aria-label="Next notifications"
                  disabled={busy || page >= feed.pages}
                  onClick={() => change(page + 1, onlyNew)}
                >
                  <ChevronRight />
                </button>
              </>
            ) : (
              <span>{rider ? 'Active assignments' : 'Delivery activity'} · Newest first</span>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
