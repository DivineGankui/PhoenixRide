import { AccessButton, AccessDialog } from './RiderAccess.jsx'
import { useState } from 'react'
import {
  Motorbike,
  Plus,
  MapPin,
  Pencil,
  Phone,
  Check,
  LoaderCircle,
  ArrowUpRight,
  PackagePlus,
  Car,
  Truck,
  Bike,
  ChevronRight,
  UsersRound,
} from 'lucide-react'
import { Dialog } from './Panel.jsx'
import { request, initials } from './api.js'
import { AssignmentPanel } from './Assignment.jsx'
import { matchesRider, duty } from './fleet.js'

const tabs = { all: 'All riders', free: 'Available', busy: 'On delivery', off: 'Off duty' }
const vehicles = { bike: Motorbike, van: Truck, car: Car, bicycle: Bike }

function TeamBanner({ data, add, queue }) {
  return (
    <section className="team-banner">
      <div className="team-art" aria-hidden="true">
        <svg viewBox="0 0 480 170" fill="none">
          <defs>
            <pattern
              id="blocks"
              width="124"
              height="100"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(-26)"
            >
              <path
                d="M0 2H124M2 0V100M65 0V100M65 55H124M0 32H65M0 67H65"
                stroke="#425774"
                strokeWidth="4"
              />
              <path d="M30 32V67M92 55V100" stroke="#425774" strokeWidth="2" />
            </pattern>
          </defs>
          <rect width="480" height="170" fill="url(#blocks)" opacity=".52" />
          <path
            d="M0 10L138 170M270 0L430 170M0 150L302 0M216 170L480 40"
            stroke="#425774"
            strokeWidth="9"
            opacity=".6"
          />
          <path
            className="route-line"
            d="M80 76L164 35Q172 31 178 38L266 129Q272 135 282 130L407 69"
            stroke="#ff9965"
            strokeWidth="3"
            strokeDasharray="6 8"
            strokeLinecap="round"
          />
          <circle cx="80" cy="76" r="8" fill="#ff671d" stroke="white" strokeWidth="3" />
          <ellipse
            className="beacon"
            cx="407"
            cy="69"
            rx="33"
            ry="14"
            fill="#ff7b3c"
            opacity=".23"
          />
          <g className="pin">
            <path d="M407 69Q387 46 387 35a20 20 0 1 1 40 0Q427 46 407 69" fill="#ff6621" />
            <circle cx="407" cy="35" r="8" fill="white" />
          </g>
        </svg>
        <img src="/images/night-courier.svg" alt="" />
      </div>
      <h2>Rider management</h2>
      <p>
        {data.riders.length
          ? data.riders.filter((r) => r.onDuty).length +
            ' of ' +
            data.riders.length +
            (data.riders.length === 1 ? ' rider on duty' : ' riders on duty')
          : 'Build your team and assign deliveries.'}
      </p>
      <div className="team-actions">
        {data.user.addRiders && (
          <button className="primary" onClick={add}>
            <Plus />
            Add rider
          </button>
        )}
        <button className="waiting" onClick={queue}>
          Unassigned <b>{data.unassigned}</b>
          <ChevronRight size={15} />
        </button>
      </div>
    </section>
  )
}

function RiderForm({ rider, data, close, saved }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fields, setFields] = useState({})
  const [onDuty, setDuty] = useState(rider?.onDuty ?? true)
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form))
    setBusy(true)
    setFields({})
    setError('')
    try {
      const fresh = await request('riders/' + (rider?.id || 'create') + '/', {
        ...values,
        on_duty: String(onDuty),
        revision: String(rider?.revision || ''),
      })
      saved(fresh)
    } catch (err) {
      setError(err.message)
      if (err.fields) {
        setFields(err.fields)
        setTimeout(() => form.elements.namedItem(Object.keys(err.fields)[0])?.focus(), 0)
      }
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog title={rider ? 'Edit rider' : 'Add rider'} busy={busy} close={close}>
      <form onSubmit={submit}>
        <div className="drawer-scroll">
          <fieldset disabled={busy}>
            <legend>Rider details</legend>
            {[
              ['name', 'Full name', 'e.g. Kwame Mensah', 100],
              ['phone', 'Phone number', 'e.g. 024 000 0000', 25],
              ['area', 'Service area (optional)', 'e.g. East Legon', 80],
            ].map(([key, label, placeholder, max]) => (
              <label key={key}>
                {label}
                <input
                  required={key !== 'area'}
                  name={key}
                  type={key === 'phone' ? 'tel' : 'text'}
                  maxLength={max}
                  defaultValue={rider?.[key]}
                  placeholder={placeholder}
                  aria-invalid={!!fields[key]}
                />
                <small role="alert">{fields[key]?.[0]}</small>
              </label>
            ))}
            <label>
              Vehicle
              <select name="vehicle" defaultValue={rider?.vehicle || 'bike'}>
                {Object.entries(data.vehicles).map(([key, v]) => (
                  <option key={key} value={key}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Registration number (optional)
              <input
                name="plate"
                defaultValue={rider?.plate}
                maxLength={20}
                placeholder="e.g. M-24-1234"
              />
              <small role="alert">{fields.plate?.[0]}</small>
            </label>
            <label className="duty-switch">
              <span>
                {onDuty ? 'On duty' : 'Off duty'}
                <small>
                  {onDuty
                    ? 'Can receive new assignments.'
                    : 'Keeps existing jobs. No new assignments.'}
                </small>
              </span>
              <input
                type="checkbox"
                role="switch"
                aria-label="On duty"
                checked={onDuty}
                onChange={(e) => setDuty(e.target.checked)}
              />
            </label>
          </fieldset>
        </div>
        <div className="drawer-bottom">
          {error && <p role="alert">{error}</p>}
          <button className="primary" type="submit" disabled={busy}>
            {busy ? <LoaderCircle className="spin" /> : <Check />}
            {rider ? 'Save changes' : 'Save rider'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

function RiderCard({ data, rider: r, index, edit, assign, view, access }) {
  const Vehicle = vehicles[r.vehicle]
  const state = duty(r)
  return (
    <article className="surface rider-card" style={{ '--delay': Math.min(index, 8) * 55 + 'ms' }}>
      <div className="rider-heading">
        <span className={'initials tint' + (r.id % 5)}>{initials(r.name)}</span>
        <div>
          <h3 title={r.name}>{r.name}</h3>
          <span className={'rider-state ' + state}>
            <i />
            {tabs[state]}
          </span>
        </div>
        {data.user.editRiders && (
          <button
            className="icon-btn"
            title="Edit rider"
            aria-label={'Edit ' + r.name}
            onClick={edit}
          >
            <Pencil />
          </button>
        )}
      </div>
      <div className="rider-info">
        <a href={'tel:' + r.phone}>
          <Phone />
          {r.phone}
        </a>
        <span>
          <MapPin />
          {r.area || 'No area set'}
        </span>
        <span>
          <Vehicle />
          {data.vehicles[r.vehicle]} {r.plate && <b>{r.plate}</b>}
        </span>
      </div>
      {data.user.manageAccess && <AccessButton rider={r} open={access} />}
      <div className="workload">
        <button onClick={() => view({ open: 'true' })}>
          <b>{r.active}</b> Active <ArrowUpRight />
        </button>
        <button onClick={() => view({ status: 'delivered' })}>
          <b>{r.completed}</b> Delivered <ArrowUpRight />
        </button>
      </div>
      <div className="rider-actions">
        <button className="text-button" onClick={() => view({})}>
          View jobs
          <ChevronRight size={15} />
        </button>
        {data.user.assignRiders && (
          <button
            className="outline"
            disabled={!r.onDuty}
            title={r.onDuty ? 'Assign an open delivery' : 'Set this rider on duty first'}
            aria-label={'Assign delivery to ' + r.name}
            onClick={assign}
          >
            <PackagePlus size={16} />
            Assign delivery
          </button>
        )}
      </div>
    </article>
  )
}

export function Riders({ data, search, navigate, refresh, clear }) {
  const [tab, setTab] = useState('all')
  const [panel, setPanel] = useState(null)
  const [limit, show] = useState(12)
  const counts = { all: data.riders.length, free: 0, busy: 0, off: 0 }
  data.riders.forEach((r) => counts[duty(r)]++)
  const visible = data.riders.filter(
    (r) => (tab === 'all' || duty(r) === tab) && matchesRider(r, search, data.vehicles),
  )
  function close() {
    setPanel(null)
    refresh()
  }
  function finish(note) {
    setPanel(null)
    refresh(note)
  }
  return (
    <>
      <TeamBanner
        data={data}
        add={() => setPanel({ type: 'form' })}
        queue={() => navigate('deliveries', { rider: 'unassigned' })}
      />
      <div className="team-tabs" role="group" aria-label="Rider availability">
        {Object.entries(tabs).map(([key, title]) => (
          <button
            key={key}
            aria-pressed={tab === key}
            onClick={() => {
              setTab(key)
              show(12)
            }}
          >
            {title}
            <span>{counts[key]}</span>
          </button>
        ))}
      </div>
      {visible.length ? (
        <div className="rider-grid" key={tab}>
          {visible.slice(0, limit).map((r, i) => (
            <RiderCard
              key={r.id}
              rider={r}
              data={data}
              index={i}
              access={() => setPanel({ type: 'access', rider: r })}
              edit={() => setPanel({ type: 'form', rider: r })}
              assign={() => setPanel({ type: 'assignment', rider: r })}
              view={(filters) => navigate('deliveries', { rider: String(r.id), ...filters })}
            />
          ))}
        </div>
      ) : (
        <div className="surface empty">
          <UsersRound size={38} />
          <h3>{data.riders.length ? 'No matching riders' : 'No riders yet'}</h3>
          {data.riders.length ? (
            <button
              className="text-button"
              onClick={() => {
                setTab('all')
                clear()
              }}
            >
              Clear filters
            </button>
          ) : (
            <p>
              {data.user.addRiders
                ? 'Add your first rider to start assigning deliveries.'
                : 'Rider profiles will appear here.'}
            </p>
          )}
        </div>
      )}
      {visible.length > limit && (
        <button className="outline more-riders" onClick={() => show(limit + 12)}>
          Show more riders
        </button>
      )}
      {panel?.type === 'access' && (
        <AccessDialog rider={panel.rider} close={close} saved={finish} />
      )}
      {panel?.type === 'form' && (
        <RiderForm
          rider={panel.rider}
          data={data}
          close={close}
          saved={(fresh) => {
            setTab('all')
            clear()
            if (!panel.rider) {
              show(12)
              window.scrollTo(0, 0)
            }
            finish(fresh.name + (panel.rider ? ' updated' : ' added'))
          }}
        />
      )}
      {panel?.type === 'assignment' && (
        <AssignmentPanel
          rider={panel.rider}
          data={data}
          close={close}
          saved={(fresh, note) => finish(note + ' · ' + fresh.number)}
        />
      )}
    </>
  )
}
