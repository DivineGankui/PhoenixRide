import { useEffect, useState } from 'react'
import {
  Motorbike,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Search,
  LoaderCircle,
  ArrowRight,
  History,
  UserMinus,
} from 'lucide-react'
import { Dialog, Badge } from './Panel.jsx'
import { request, initials, displayTime } from './api.js'
import { assignmentBody, matchesRider } from './fleet.js'

export function RiderSummary({ order, edit, start }) {
  const rider = order.rider
  return (
    <section className="rider-summary">
      <div>
        <Motorbike size={21} />
        <div>
          <small>Assigned rider</small>
          <strong>{rider?.name || 'Unassigned'}</strong>
          {rider && (
            <a href={'tel:' + rider.phone}>
              {rider.phone}
              {rider.plate && ' · ' + rider.plate}
            </a>
          )}
        </div>
        {edit && (
          <button className="text-button" onClick={start}>
            {rider ? 'Change' : 'Assign rider'}
            <ChevronRight size={15} />
          </button>
        )}
      </div>
      {!!order.assignments?.length && (
        <details>
          <summary>
            <History size={14} />
            Assignment history ({order.assignments.length})
          </summary>
          {order.assignments.map((a, i) => (
            <p key={i}>
              {a.rider ? 'Assigned to ' + a.rider : 'Assignment removed'}
              <small>
                {a.actor} · {displayTime(a.time)}
              </small>
            </p>
          ))}
        </details>
      )}
    </section>
  )
}

function Route({ order, labels }) {
  return (
    <div className="route-summary">
      <span>
        <strong>{order.name}</strong>
        <Badge status={order.status} labels={labels} />
      </span>
      <small>{order.number}</small>
      <p>
        {order.pickup} <ArrowRight size={13} /> {order.destination}
      </p>
    </div>
  )
}

function RiderLine({ rider, vehicles }) {
  return (
    <div className="rider-line">
      <span className={'initials tint' + (rider.id % 5)}>{initials(rider.name)}</span>
      <div>
        <strong>{rider.name}</strong>
        <small>
          {[vehicles[rider.vehicle], rider.plate, rider.area].filter(Boolean).join(' · ')}
        </small>
        <small>{rider.phone}</small>
      </div>
      <span className={'badge ' + (rider.active ? 'in_transit' : 'delivered')}>
        {rider.active ? rider.active + ' active' : 'Available'}
      </span>
    </div>
  )
}

// Start from a delivery to pick a rider, or from a rider to pick an unassigned delivery.
export function AssignmentPanel({ order, rider, data, close, saved }) {
  const [list, setList] = useState(null)
  const [choice, select] = useState(null)
  const [query, search] = useState('')
  const [page, setPage] = useState(1)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [retry, reload] = useState(0)
  const [stale, setStale] = useState(false)
  const [latest, setLatest] = useState(null)
  const fromRider = !!rider
  const remoteTerm = fromRider ? query : ''
  useEffect(() => {
    const controller = new AbortController()
    setList(null)
    const timer = setTimeout(
      () => {
        const params = {
          section: 'deliveries',
          rider: 'unassigned',
          q: remoteTerm,
          page: String(page),
        }
        request(
          fromRider ? 'data/' : 'riders/',
          fromRider ? params : null,
          AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
        )
          .then((res) => {
            if (!controller.signal.aborted) setList(res)
          })
          .catch((err) => {
            if (!controller.signal.aborted) setError(err.message)
          })
      },
      remoteTerm ? 230 : 0,
    )
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [remoteTerm, page, fromRider, retry])
  const removing = choice === 'remove'
  const target = rider || (removing ? null : choice)
  const delivery = order || choice
  const choices = fromRider
    ? list?.rows
    : list?.riders
        .filter(
          (r) => r.onDuty && r.id !== order.rider?.id && matchesRider(r, query, list.vehicles),
        )
        .sort((a, b) => a.active - b.active)

  async function submit() {
    if (busy || !choice) return
    setBusy(true)
    setError('')
    try {
      const fresh = await request(
        'delivery/' + delivery.id + '/rider/',
        assignmentBody(delivery, target),
      )
      saved(fresh, target ? 'Assigned to ' + target.name : 'Assignment removed')
    } catch (err) {
      setError(err.message)
      if (err.delivery || fromRider) {
        setLatest(err.delivery)
        setStale(true)
      } else {
        select(null)
        reload((n) => n + 1)
      }
    } finally {
      setBusy(false)
    }
  }
  function dismiss() {
    if (stale && latest && order) saved(latest, '')
    else close()
  }
  const title = fromRider ? 'Assign delivery' : order.rider ? 'Change rider' : 'Assign rider'
  return (
    <Dialog title={title} close={dismiss} busy={busy}>
      <div className="drawer-scroll assign">
        <div className="fixed-choice">
          {fromRider ? (
            <RiderLine rider={rider} vehicles={data.vehicles} />
          ) : (
            <Route order={order} labels={data.labels} />
          )}
          {order?.rider && <small>Current rider · {order.rider.name}</small>}
        </div>
        {error && <p role="alert">{error}</p>}
        {!stale &&
          (!choice ? (
            <>
              <h3>{fromRider ? 'Unassigned deliveries' : 'On-duty riders'}</h3>
              <div className="search">
                <Search size={17} />
                <input
                  type="search"
                  maxLength={100}
                  aria-label={fromRider ? 'Find a delivery' : 'Find a rider'}
                  placeholder={
                    fromRider
                      ? 'Tracking number, customer or location'
                      : 'Name, area, vehicle or phone'
                  }
                  value={query}
                  onChange={(e) => {
                    setError('')
                    search(e.target.value)
                    setPage(1)
                  }}
                />
              </div>
              {!list ? (
                <div className="empty">
                  {error ? (
                    <button
                      className="text-button"
                      onClick={() => {
                        setError('')
                        reload((n) => n + 1)
                      }}
                    >
                      Try again
                    </button>
                  ) : (
                    <LoaderCircle className="spin" />
                  )}
                </div>
              ) : !choices.length ? (
                <div className="empty">
                  <p>
                    {query
                      ? 'No matches found.'
                      : fromRider
                        ? 'No open deliveries are waiting for a rider.'
                        : 'No other riders are on duty. Add or update a rider in Riders.'}
                  </p>
                </div>
              ) : (
                <div className="choices" key={page}>
                  {choices.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        setError('')
                        select(item)
                      }}
                    >
                      {fromRider ? (
                        <Route order={item} labels={data.labels} />
                      ) : (
                        <RiderLine rider={item} vehicles={list.vehicles} />
                      )}
                      <ChevronRight size={16} />
                    </button>
                  ))}
                </div>
              )}
              {list?.pages > 1 && (
                <div className="pages">
                  <button
                    className="icon-btn"
                    aria-label="Previous results"
                    disabled={list.page <= 1}
                    onClick={() => setPage(list.page - 1)}
                  >
                    <ChevronLeft />
                  </button>
                  {list.page} / {list.pages}
                  <button
                    className="icon-btn"
                    aria-label="Next results"
                    disabled={list.page === list.pages}
                    onClick={() => setPage(list.page + 1)}
                  >
                    <ChevronRight />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="review-assignment">
              <h3>{removing ? 'Remove ' + order.rider.name + '?' : 'Confirm assignment'}</h3>
              {!removing &&
                (fromRider ? (
                  <Route order={choice} labels={data.labels} />
                ) : (
                  <RiderLine rider={choice} vehicles={list.vehicles} />
                ))}
              <p>
                {removing
                  ? 'This delivery will return to the unassigned queue.'
                  : 'Contact the rider directly to arrange pickup.'}{' '}
                The delivery status will stay the same.
              </p>
            </div>
          ))}
      </div>
      <div className="drawer-bottom actions">
        <button
          className="outline"
          disabled={busy}
          onClick={() => {
            if (choice && !stale) {
              select(null)
              setError('')
            } else dismiss()
          }}
        >
          {stale ? 'Close' : 'Go back'}
        </button>
        {choice && !stale ? (
          <button
            className={'primary ' + (removing ? 'danger' : '')}
            disabled={busy}
            onClick={submit}
          >
            {busy ? <LoaderCircle className="spin" /> : <CheckCircle2 />}
            {removing ? 'Remove rider' : 'Confirm assignment'}
          </button>
        ) : (
          !stale &&
          order?.rider && (
            <button className="text-danger" onClick={() => select('remove')}>
              <UserMinus size={16} />
              Remove rider
            </button>
          )
        )}
      </div>
    </Dialog>
  )
}
