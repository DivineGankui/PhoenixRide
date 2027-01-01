import { useState } from 'react'
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  MessageSquareText,
  Star,
} from 'lucide-react'
import { request, displayTime } from '../dispatch/api.js'
import Stars from './Stars.jsx'

const states = { pending: 'Pending', approved: 'Approved', hidden: 'Hidden' }

function ReviewCard({ row, index, canChange, refresh, open }) {
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  async function update(state) {
    if (busy) return
    wait(true)
    fail('')
    try {
      await request('reviews/' + row.id + '/', { state, revision: String(row.revision) })
      refresh(state === 'approved' ? 'Review approved' : 'Review hidden')
    } catch (e) {
      fail(e.message)
    } finally {
      wait(false)
    }
  }
  return (
    <article className="rv-entry" style={{ '--rv-i': Math.min(index, 5) }}>
      <div className="rv-entry-head">
        <strong>{row.rider}</strong>
        <Stars value={row.stars} />
        <span className="rv-state" data-state={row.state}>
          {states[row.state]}
        </span>
      </div>
      <div className="rv-sub">
        <button type="button" onClick={() => open(row.delivery)}>
          {row.number} <ArrowUpRight size={14} />
        </button>
        <time>{displayTime(row.created)}</time>
      </div>
      <p className="rv-comment">{row.comment || <em>Rating only</em>}</p>
      <div className="rv-moderation">
        <span>
          {row.moderated
            ? states[row.state] +
              ' by ' +
              (row.moderator || 'former staff') +
              ' · ' +
              displayTime(row.moderated)
            : 'Awaiting moderation'}
        </span>
        {canChange && (
          <div className="rv-line">
            {row.state !== 'hidden' && (
              <button className="outline" disabled={busy} onClick={() => update('hidden')}>
                <EyeOff size={15} />
                Hide
              </button>
            )}
            {row.state !== 'approved' && (
              <button className="primary" disabled={busy} onClick={() => update('approved')}>
                <Check size={15} />
                Approve
              </button>
            )}
          </div>
        )}
      </div>
      {error && <div role="alert">{error}</div>}
    </article>
  )
}

export default function ReviewQueue({ data, query, filter, refresh, open }) {
  const { reviewCounts: counts, rows, page, pages } = data
  return (
    <section className="surface rv-queue">
      <div className="rv-heading">
        <span className="rv-medal">
          <MessageSquareText size={22} />
        </span>
        <div>
          <h2>Rider reviews</h2>
          <p>Approved reviews count toward rider scores. Hide comments with personal details.</p>
        </div>
      </div>
      <div className="rv-tools">
        <div className="rv-tabs">
          {Object.entries({ '': 'All', ...states }).map(([key, name]) => (
            <button
              key={key}
              aria-pressed={key === query.status}
              onClick={() => filter({ status: key })}
            >
              {name}
              <b>{key ? counts[key] || 0 : Object.values(counts).reduce((a, b) => a + b, 0)}</b>
            </button>
          ))}
        </div>
        <label>
          <Star size={15} />
          <select
            aria-label="Filter by rating"
            value={query.stars || ''}
            onChange={(e) => filter({ stars: e.target.value })}
          >
            <option value="">All ratings</option>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? 'star' : 'stars'}
              </option>
            ))}
          </select>
        </label>
      </div>
      {rows.map((row, i) => (
        <ReviewCard
          key={row.id + '-' + row.revision}
          row={row}
          index={i}
          canChange={data.user.moderateReviews}
          refresh={refresh}
          open={open}
        />
      ))}
      {!rows.length && (
        <div className="rv-empty">
          {query.q || query.status || query.stars
            ? 'No matching reviews.'
            : 'Customer reviews will appear here after completed deliveries.'}
        </div>
      )}
      {pages > 1 && (
        <div className="rv-pages">
          <button
            className="icon-btn"
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => filter({ page: page - 1 })}
          >
            <ChevronLeft />
          </button>
          {page} / {pages}
          <button
            className="icon-btn"
            aria-label="Next page"
            disabled={page >= pages}
            onClick={() => filter({ page: page + 1 })}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </section>
  )
}
