import { useState } from 'react'
import { ChevronRight, MessageSquareText, Star } from 'lucide-react'
import { Dialog } from '../dispatch/Panel.jsx'
import Stars from './Stars.jsx'

export default function RiderRating({ ratings }) {
  const [open, setOpen] = useState(false)
  const { average, count, distribution, comments } = ratings
  const score = count ? average.toFixed(2) : '—'
  const caption = count
    ? count + (count === 1 ? ' approved review' : ' approved reviews')
    : 'No ratings yet'
  return (
    <>
      <button
        type="button"
        className="surface rv-score"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        <span className="rv-medal">
          <Star fill="currentColor" size={19} />
        </span>
        <span>
          <strong>Rider rating</strong>
          <small>{caption}</small>
        </span>
        <span className="rv-score-num" key={score}>
          {score}
          <small> / 5</small>
        </span>
        <Stars value={average || 0} />
        <ChevronRight size={19} />
      </button>
      {open && (
        <Dialog title="Rider performance" close={() => setOpen(false)}>
          <div className="drawer-scroll rv-performance">
            <div className="rv-summary">
              <div>
                <b>{score}</b>
                <Stars value={average || 0} />
                <small>{caption}</small>
              </div>
              <div className="rv-bars">
                {distribution.map((amount, i) => (
                  <div key={i} aria-label={5 - i + ' stars, ' + amount + ' reviews'}>
                    {5 - i}
                    <Star size={11} fill="currentColor" />
                    <span>
                      <i
                        key={amount}
                        style={{ width: (count ? (100 * amount) / count : 0) + '%' }}
                      />
                    </span>
                    {amount}
                  </div>
                ))}
              </div>
            </div>
            <h3 className="rv-line">
              <MessageSquareText size={18} /> Recent customer feedback
            </h3>
            {comments.length ? (
              comments.map((item, i) => (
                <article key={i} className="rv-feedback" style={{ '--rv-i': i }}>
                  <Stars value={item.stars} />
                  <p className="rv-comment">{item.comment}</p>
                </article>
              ))
            ) : (
              <p className="rv-empty">Your latest approved comments will appear here.</p>
            )}
          </div>
        </Dialog>
      )}
    </>
  )
}
