import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock3,
  Inbox,
  ListFilter,
  RotateCcw,
} from 'lucide-react'
import { displayTime } from '../dispatch/api.js'
import { money } from '../pricing/Fare.jsx'
import { names } from './RefundStatus.jsx'

const filters = [
  ['', 'All cancellations', ListFilter],
  ['action', 'Needs attention', RotateCcw],
  ['progress', 'In progress', Clock3],
  ['done', 'Refunded', CircleCheck],
]
export default function Queue({ data, query, filter, open }) {
  const { rows, groups, page, pages } = data
  const all = Object.values(groups).reduce((v, n) => v + n, 0)
  return (
    <div className="cx-queue">
      <div className="cx-filters">
        {filters.map(([key, label, Icon], i) => (
          <button
            key={key}
            className="surface"
            style={{ '--cx-i': i }}
            aria-pressed={query.status === key}
            onClick={() => filter({ status: key })}
          >
            <span>
              <Icon size={18} />
              {label}
            </span>
            <strong>{key ? groups[key] : all}</strong>
          </button>
        ))}
      </div>
      <section className="surface cx-list">
        <div className="cx-list-title">
          <div>
            <h2>Cancellations &amp; refunds</h2>
            <p>Open a delivery to review its payment and cancellation details.</p>
          </div>
          <span>Paystack · Test mode</span>
        </div>
        {rows.length ? (
          rows.map((row, i) => {
            const p = row.payment
            const status = p?.refund?.additionalCharge ? 'manual' : p?.refund?.status
            const label =
              names[status] ||
              (p?.unconfirmed
                ? 'Verify payment'
                : p?.state === 'review'
                  ? 'Check payment'
                  : p
                    ? 'No refund due'
                    : 'No payment record')
            return (
              <button
                className="cx-row"
                key={row.id}
                style={{ '--cx-i': Math.min(i, 6) }}
                onClick={() => open(row.id)}
              >
                <span>
                  <strong>{row.name}</strong>
                  <small>{row.number}</small>
                </span>
                <span>
                  {row.reason || 'Cancelled by dispatch'}
                  <small>{displayTime(row.time)} GMT</small>
                </span>
                <span>
                  <b className="cx-chip" data-state={status || ''}>
                    {label}
                  </b>
                </span>
                <span>
                  {p?.paidAt && p.amount ? money(p.amount) : '—'}
                  <small>
                    {p?.method === 'momo' ? 'Mobile Money' : p ? 'Cash on delivery' : 'No payment'}
                  </small>
                </span>
                <ArrowUpRight size={17} />
              </button>
            )
          })
        ) : (
          <div className="cx-empty">
            <Inbox size={28} />
            {query.status || query.q ? 'No matching cancellations' : 'No cancelled deliveries yet'}
          </div>
        )}
        {pages > 1 && (
          <div className="pages">
            <button
              disabled={page <= 1}
              aria-label="Previous page"
              onClick={() => filter({ page: page - 1 })}
            >
              <ChevronLeft />
            </button>
            {page} / {pages}
            <button
              disabled={page >= pages}
              aria-label="Next page"
              onClick={() => filter({ page: page + 1 })}
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
