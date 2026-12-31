import {
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileCheck2,
  LockKeyhole,
  MapPin,
  PackageCheck,
  Printer,
  UserRound,
} from 'lucide-react'
import { displayTime } from '../dispatch/api.js'

const time = (t) =>
  displayTime(t, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

export function Receipt({ order }) {
  const proof = order.proof
  if (order.status !== 'delivered') return null
  if (!proof)
    return <p className="pod-legacy">No handover receipt was recorded for this delivery.</p>
  return (
    <section className="pod-receipt" aria-label="Proof of delivery">
      <div className="pod-stamp">
        <BadgeCheck size={26} />
        <h3>Proof of delivery</h3>
      </div>
      <div className="pod-print-only">
        PhoenixRide · {order.number}
        <br />
        {order.type} · {order.destination}
      </div>
      <dl>
        <div>
          <dt>Received by</dt>
          <dd>{proof.recipient}</dd>
        </div>
        <div>
          <dt>Recipient type</dt>
          <dd>{proof.role}</dd>
        </div>
        <div>
          <dt>Handover time</dt>
          <dd>{time(proof.time)} GMT</dd>
        </div>
        <div>
          <dt>Recorded by</dt>
          <dd>{proof.recordedBy}</dd>
        </div>
      </dl>
      <button className="text-button" onClick={() => window.print()}>
        <Printer size={16} />
        Print receipt
      </button>
    </section>
  )
}

export function ProofLibrary({ data, open, filtered, reset, onPage }) {
  return (
    <>
      <section className="pod-heading">
        <div>
          <span>
            <LockKeyhole size={14} />
            Staff only
          </span>
          <h2>Handover receipts</h2>
          <p>
            {data.total.toLocaleString()} {filtered ? 'matching ' : ''}
            {data.total === 1 ? 'receipt' : 'receipts'} · Newest first
          </p>
        </div>
        <div className="pod-art" aria-hidden="true">
          <svg viewBox="0 0 280 136" fill="none">
            <circle cx="173" cy="82" r="98" stroke="#ffffff20" strokeWidth="22" />
            <path
              d="M0 85C65 149 57 11 129 78S228 145 282 51"
              stroke="#ffa373"
              strokeWidth="2"
              strokeDasharray="5 6"
            />
            <g className="pod-paper">
              <g transform="rotate(10 170 77)">
                <rect x="124" y="16" width="96" height="128" rx="12" fill="#ff6a22" />
                <rect x="114" y="20" width="96" height="125" rx="10" fill="#f7f9ff" />
                <path d="M130 42h34" stroke="#ff631c" strokeWidth="8" strokeLinecap="round" />
                <path
                  d="M130 62h61M130 75h46M130 88h55"
                  stroke="#ccd7e9"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <path
                  d="M130 110l13-7 3 6 12-3"
                  stroke="#394b6d"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </g>
            </g>
            <g className="pod-mark">
              <circle cx="211" cy="95" r="25" fill="#07996e" stroke="#d4fff0" strokeWidth="4" />
              <path
                d="m200 95 8 8 15-17"
                stroke="white"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          </svg>
        </div>
      </section>
      {!data.rows.length ? (
        <div className="surface empty">
          <FileCheck2 size={40} />
          <h3>{filtered ? 'No matching receipts' : 'No handover receipts yet'}</h3>
          {filtered ? (
            <button className="text-button" onClick={reset}>
              Clear filters
            </button>
          ) : (
            <p>Receipts appear here when a rider or dispatcher saves proof of delivery.</p>
          )}
        </div>
      ) : (
        <section className="pod-grid" aria-label="Delivery receipts">
          {data.rows.map((r, i) => (
            <button
              className="surface pod-ticket"
              key={r.id}
              style={{ '--delay': Math.min(6, i) * 48 + 'ms' }}
              onClick={() => open(r.id)}
            >
              <span className="pod-ticket-head">
                <span>
                  <PackageCheck size={19} />
                </span>
                <strong>{r.type}</strong>
                <ChevronRight size={17} />
              </span>
              <small>{r.number}</small>
              <span className="pod-ticket-person">
                <small>{r.role}</small>
                <strong>{r.recipient}</strong>
              </span>
              <span className="pod-line">
                <MapPin />
                {r.destination}
              </span>
              <span className="pod-line">
                <UserRound />
                Recorded by {r.recordedBy}
              </span>
              <span className="pod-line pod-date">
                <Clock3 />
                {time(r.time)}
                <b>View receipt</b>
              </span>
            </button>
          ))}
        </section>
      )}
      {data.pages > 1 && (
        <div className="pages">
          <span>
            {data.first}–{data.last} of {data.total}
          </span>
          <button
            className="icon-btn"
            disabled={data.page <= 1}
            aria-label="Previous receipts"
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
            aria-label="Next receipts"
            onClick={() => onPage(data.page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </>
  )
}
