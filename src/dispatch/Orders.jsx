import Reason from '../cancellations/Reason.jsx'
import { MethodPicker } from '../payments/Payment.jsx'
import CustomerLink from './CustomerLink.jsx'
import { StaffPayment } from '../payments/Ledger.jsx'
import { AreaList, FareCard, useFare } from '../pricing/Fare.jsx'
import Handover from '../proof/Handover.jsx'
import { Receipt } from '../proof/Receipts.jsx'
import { useState, useEffect, useRef } from 'react'
import {
  Check,
  Copy,
  Phone,
  PackageOpen,
  MapPin,
  CircleDot,
  ChevronRight,
  ChevronLeft,
  LoaderCircle,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react'
import { request, displayTime, initials } from './api.js'

import { Dialog, Badge } from './Panel.jsx'
import { AssignmentPanel, RiderSummary } from './Assignment.jsx'

export function Orders({ data, activity, overview, onOpen, onPage, onAll, onReset, filtered }) {
  return (
    <section className="surface orders">
      <div className="table-head">
        <h2>{overview ? 'Recent deliveries' : activity ? 'Status history' : 'All deliveries'}</h2>
        {overview ? (
          <button className="text-button" onClick={onAll}>
            View all <ChevronRight size={16} />
          </button>
        ) : (
          <span>
            {data.total} {activity ? 'events' : 'deliveries'}
          </span>
        )}
      </div>
      {!data.rows.length ? (
        <div className="empty">
          <PackageOpen size={38} />
          <h3>{filtered ? 'No matches' : activity ? 'No activity yet' : 'No deliveries yet'}</h3>
          {filtered ? (
            <button className="text-button" onClick={onReset}>
              Clear filters
            </button>
          ) : (
            <p>
              {activity
                ? 'Status changes will appear here.'
                : 'New bookings will appear here as they arrive.'}
            </p>
          )}
        </div>
      ) : (
        <>
          <table className={activity ? 'activity' : 'deliveries'}>
            <thead>
              <tr>
                <th>Customer</th>
                <th>{activity ? 'Updated by' : 'Route'}</th>
                {!activity && <th>{data.user.seeRiders ? 'Service / Rider' : 'Service'}</th>}
                <th>Status</th>
                <th>{activity ? 'Updated' : 'Booked'}</th>
                <th aria-label="Open" />
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row, i) => (
                <tr
                  key={row.id + ':' + row.status}
                  style={{ '--delay': Math.min(i, 6) * 38 + 'ms' }}
                  onClick={() => onOpen(row.id)}
                >
                  <td className="customer">
                    <button
                      type="button"
                      aria-label={'View ' + row.name + ' ' + row.number}
                      onClick={(e) => {
                        e.stopPropagation()
                        onOpen(row.id)
                      }}
                    >
                      <span className={'initials tint' + (row.id % 5)}>{initials(row.name)}</span>
                      <span>
                        <strong>{row.name}</strong>
                        <small>{row.number}</small>
                      </span>
                    </button>
                  </td>
                  <td className="route-cell">
                    {activity ? (
                      <span>{row.actor}</span>
                    ) : (
                      <>
                        <div title={row.pickup}>
                          <CircleDot size={13} />
                          <span>{row.pickup}</span>
                        </div>
                        <div title={row.destination}>
                          <MapPin size={13} />
                          <span>{row.destination}</span>
                        </div>
                      </>
                    )}
                  </td>
                  {!activity && (
                    <td className="service-cell">
                      {row.type}
                      {data.user.seeRiders && (
                        <small className="assigned-name">
                          {row.rider__name ||
                            (!['delivered', 'cancelled'].includes(row.status) ? 'Unassigned' : '')}
                        </small>
                      )}
                    </td>
                  )}
                  <td className="state-cell">
                    <Badge labels={data.labels} status={row.status} />
                  </td>
                  <td className="time-cell">{displayTime(row.time || row.created_at)}</td>
                  <td className="chev">
                    <ChevronRight size={18} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!overview && (
            <div className="pages">
              <span>
                {data.first}–{data.last} of {data.total}
              </span>
              <button
                className="icon-btn"
                disabled={data.page <= 1}
                aria-label="Previous page"
                onClick={() => onPage(data.page - 1)}
              >
                <ChevronLeft />
              </button>
              <b>
                {data.page} / {data.pages}
              </b>
              <button
                className="icon-btn"
                disabled={data.page >= data.pages}
                aria-label="Next page"
                onClick={() => onPage(data.page + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}

function TrackingNumber({ number }) {
  const [hint, setHint] = useState('')
  useEffect(() => {
    if (!hint) return
    const timer = setTimeout(() => setHint(''), 2200)
    return () => clearTimeout(timer)
  }, [hint])
  async function copy() {
    try {
      await navigator.clipboard.writeText(number)
      setHint('Copied')
    } catch {
      setHint('Select the number to copy it.')
    }
  }
  return (
    <div className="number">
      <strong>{number}</strong>
      <button className="icon-btn" onClick={copy} aria-label="Copy tracking number">
        <Copy size={16} />
      </button>
      <small role="status">{hint}</small>
    </div>
  )
}

export function Details({ id, data, close, refreshed }) {
  const [assigning, setAssigning] = useState(false)
  const [order, setOrder] = useState(null)
  const [error, setError] = useState('')
  const [choice, setChoice] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    request('delivery/' + id + '/', null, controller.signal)
      .then(setOrder)
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message)
      })
    return () => controller.abort()
  }, [id, retry])

  async function update() {
    if (busy) return
    setBusy(true)
    setSaved('')
    setError('')
    try {
      const fresh = await request('delivery/' + id + '/status/', {
        status: choice,
        ...(choice === 'cancelled' && { reason }),
        expected: order.status,
      })
      setOrder(fresh)
      setSaved('Saved · ' + data.labels[fresh.status])
      refreshed()
    } catch (err) {
      if (err.delivery) {
        setOrder(err.delivery)
        refreshed()
      }
      setError(err.message)
    } finally {
      setChoice('')
      setBusy(false)
    }
  }
  if (choice === 'delivered')
    return (
      <Handover
        order={order}
        close={close}
        back={() => setChoice('')}
        submit={async (proof) => {
          try {
            const fresh = await request('delivery/' + id + '/status/', {
              ...proof,
              status: 'delivered',
              expected: order.status,
              version: String(order.assignmentVersion),
            })
            setOrder(fresh)
            setError('')
            setSaved('Proof saved · Delivered')
          } catch (err) {
            if (!err.delivery) throw err
            setOrder(err.delivery)
            setError(err.message)
            setSaved('')
          }
          setChoice('')
          refreshed()
        }}
      />
    )
  if (assigning)
    return (
      <AssignmentPanel
        order={order}
        data={data}
        close={() => setAssigning(false)}
        saved={(fresh, note) => {
          setOrder(fresh)
          setChoice('')
          setError('')
          setSaved(note)
          setAssigning(false)
          refreshed()
        }}
      />
    )
  const canEdit = data.user.canEdit && order?.next.length > 0
  return (
    <Dialog title="Delivery details" close={close} busy={busy}>
      {!order ? (
        <div className="empty">
          {error ? (
            <>
              <p role="alert">{error}</p>
              <button
                className="text-button"
                onClick={() => {
                  setError('')
                  setRetry(retry + 1)
                }}
              >
                Try again
              </button>
            </>
          ) : (
            <LoaderCircle className="spin" />
          )}
        </div>
      ) : (
        <>
          <div className="drawer-scroll">
            <Badge status={order.status} labels={data.labels} />
            <TrackingNumber number={order.number} />
            <StaffPayment
              canRefund={data.user.canRefund}
              key={order.id}
              order={order}
              edit={data.user.canEdit}
              updated={(next) => {
                setOrder(next)
                refreshed()
              }}
            />
            <Receipt order={order} />
            {order.fare && <FareCard fare={order.fare} />}
            <div className="person">
              <span className="initials">{initials(order.name)}</span>
              <div>
                <strong>{order.name}</strong>
                <a href={'tel:' + order.phone}>{order.phone}</a>
              </div>
              <a className="icon-btn" href={'tel:' + order.phone} aria-label="Call customer">
                <Phone />
              </a>
            </div>
            {data.user.canEdit && <CustomerLink key={order.id} order={order} updated={setOrder} />}
            {data.user.seeRiders && (
              <RiderSummary
                order={order}
                edit={data.user.assignRiders && !busy && !choice && order.next.length > 0}
                start={() => setAssigning(true)}
              />
            )}
            <div className="stops">
              <div>
                <CircleDot size={17} />
                <span>
                  <small>Pickup</small>
                  {order.pickup}
                </span>
              </div>
              <div>
                <MapPin size={17} />
                <span>
                  <small>Drop-off</small>
                  {order.destination}
                </span>
              </div>
            </div>
            <dl>
              <div>
                <dt>Service</dt>
                <dd>{order.type}</dd>
              </div>
              {order.package && (
                <div>
                  <dt>Package</dt>
                  <dd>{order.package}</dd>
                </div>
              )}
              {order.notes && (
                <div>
                  <dt>Notes</dt>
                  <dd>{order.notes}</dd>
                </div>
              )}
            </dl>
            <h3>Status history</h3>
            <ol className="events">
              {[...order.events].reverse().map((event) => (
                <li key={event.status} className={event.status}>
                  <i />
                  <div>
                    <strong>{data.labels[event.status]}</strong>
                    {event.reason && <span>{event.reason}</span>}
                    <small>
                      {event.actor} ·{' '}
                      {displayTime(event.time, {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </small>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className="drawer-bottom">
            {error && <p role="alert">{error}</p>}
            {saved && !choice && (
              <p role="status" className="saved">
                {saved}
              </p>
            )}
            {canEdit ? (
              choice ? (
                <div className="confirm" role="group" aria-label="Confirm status update">
                  <strong>
                    {choice === 'cancelled'
                      ? 'Cancel this delivery?'
                      : 'Change status to “' + data.labels[choice] + '”?'}
                  </strong>
                  <p>
                    {['cancelled', 'delivered'].includes(choice) ? 'This change is final. ' : ''}The
                    customer will see this update.
                    {choice === 'cancelled' &&
                      order.payment?.paidAt &&
                      ' Review the payment separately for a refund.'}
                  </p>
                  {choice === 'cancelled' && (
                    <Reason value={reason} change={setReason} disabled={busy} staff />
                  )}
                  <div className="actions">
                    <button disabled={busy} onClick={() => setChoice('')} className="outline">
                      Go back
                    </button>
                    <button
                      className={'primary ' + (choice === 'cancelled' ? 'danger' : '')}
                      disabled={busy || (choice === 'cancelled' && !reason)}
                      onClick={update}
                    >
                      {busy ? (
                        <LoaderCircle className="spin" />
                      ) : choice === 'cancelled' ? (
                        <AlertTriangle />
                      ) : (
                        <Check />
                      )}
                      {choice === 'cancelled' ? 'Yes, cancel' : 'Save status'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="actions">
                  <button className="text-danger" onClick={() => setChoice('cancelled')}>
                    Cancel delivery
                  </button>
                  <button className="primary" onClick={() => setChoice(order.next[0])}>
                    {
                      {
                        confirmed: 'Confirm delivery',
                        picked_up: 'Mark as picked up',
                        in_transit: 'Mark out for delivery',
                        delivered: 'Mark as delivered',
                      }[order.next[0]]
                    }
                  </button>
                </div>
              )
            ) : (
              <p>{order.next.length ? 'You have view-only access.' : 'This delivery is closed.'}</p>
            )}
          </div>
        </>
      )}
    </Dialog>
  )
}

export function NewDelivery({ data, close, created }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fields, setFields] = useState({})
  const [route, setRoute] = useState({})
  const [method, setMethod] = useState('cash')
  const quote = useFare(route)
  const previous = useRef(null)
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    if (!quote.fare) return
    const form = event.currentTarget
    const values = { ...Object.fromEntries(new FormData(form)), paymentMethod: method }
    setError('')
    setFields({})
    setBusy(true)
    try {
      const draft = JSON.stringify(values)
      if (draft !== previous.current?.draft) previous.current = { draft, id: crypto.randomUUID() }
      const result = await request('create/', {
        ...values,
        requestId: previous.current.id,
        fareVersion: quote.fare.version,
      })
      created(result.number)
    } catch (err) {
      setError(err.message)
      if (err.fareChanged) {
        quote.retry()
        form.querySelector('.fare-card')?.scrollIntoView({ block: 'center' })
      }
      if (err.fields) {
        setFields(err.fields)
        form.elements.namedItem(Object.keys(err.fields)[0])?.focus()
      }
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog title="New delivery" close={close} busy={busy}>
      <form onSubmit={submit}>
        <div className="drawer-scroll">
          <fieldset disabled={busy}>
            <legend>Customer details</legend>
            <AreaList areas={quote.areas} />
            {[
              ['name', 'Full name'],
              ['phone', 'Phone number'],
              ['pickup', 'Pickup location'],
              ['destination', 'Drop-off location'],
            ].map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  required
                  name={key}
                  {...(['pickup', 'destination'].includes(key) && {
                    list: 'fare-areas',
                    onChange: (e) => setRoute({ ...route, [key]: e.target.value }),
                  })}
                  type={key === 'phone' ? 'tel' : 'text'}
                  maxLength={100}
                />
                <small role="alert">{fields[key]?.[0]}</small>
              </label>
            ))}
            <label>
              Service
              <select
                name="type"
                required
                defaultValue=""
                onChange={(e) => setRoute({ ...route, type: e.target.value })}
              >
                <option value="" disabled>
                  Select service
                </option>
                {data.services.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <small role="alert">{fields.type?.[0]}</small>
            </label>
            <FareCard {...quote} />
            <MethodPicker
              method={method}
              change={setMethod}
              available={quote.momo}
              disabled={busy || quote.loading}
            />
            <label>
              Package (optional)
              <input name="package" maxLength={80} />
            </label>
            <label>
              Notes (optional)
              <textarea name="notes" maxLength={250} rows={3} />
            </label>
          </fieldset>
        </div>
        <div className="drawer-bottom">
          {error && <p role="alert">{error}</p>}
          <button
            type="submit"
            className="primary"
            disabled={busy || !quote.fare || (method === 'momo' && !quote.momo)}
          >
            {busy ? <LoaderCircle className="spin" /> : <CheckCircle2 />}Create delivery
          </button>
        </div>
      </form>
    </Dialog>
  )
}
