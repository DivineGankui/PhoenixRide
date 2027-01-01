import { useState } from 'react'
import { CheckCircle2, Send, Star } from 'lucide-react'
import Stars, { levels } from './Stars.jsx'

const labels = ['Choose a rating', 'Very poor', 'Poor', 'Okay', 'Good', 'Excellent']
const messages = {
  pending: 'Waiting for approval',
  approved: 'Shared with your rider',
  hidden: 'Private · Hidden by dispatch',
}

export default function CustomerReview({ order, send, refresh }) {
  const [rating, rate] = useState(0)
  const [preview, hover] = useState(0)
  const [comment, write] = useState('')
  const [submitted, save] = useState(null)
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const review = order.review || submitted
  const value = preview || rating

  async function submit(event) {
    event.preventDefault()
    if (busy || !rating) return
    wait(true)
    fail('')
    try {
      const result = await send(
        'reviews',
        { number: order.number, stars: String(rating), comment },
        AbortSignal.timeout(15000),
      )
      if (!result) return
      save(result)
      refresh()
    } catch (e) {
      fail(e.responseMessage || 'Could not save your review. Check your connection and try again.')
    } finally {
      wait(false)
    }
  }

  if (review)
    return (
      <div className="rv-receipt" role="status">
        <div className="rv-line">
          <CheckCircle2 size={18} />
          <strong>{submitted ? 'Thank you for your feedback' : 'Your rider review'}</strong>
        </div>
        <Stars value={review.stars} />
        {review.comment && <p className="rv-comment">{review.comment}</p>}
        <small>{messages[review.state]}</small>
      </div>
    )
  if (!order.canReview) return null
  return (
    <form className="rv-form" onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend>How was your rider?</legend>
        <div className="rv-pick" onPointerLeave={() => hover(0)}>
          {levels.map((n) => (
            <label
              key={n}
              data-on={n <= value}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') hover(n)
              }}
            >
              <input
                type="radio"
                name="stars"
                value={n}
                checked={rating === n}
                aria-label={n + (n === 1 ? ' star, ' : ' stars, ') + labels[n]}
                onChange={() => {
                  rate(n)
                  hover(0)
                }}
                required
              />
              <Star size={32} strokeWidth={1.5} aria-hidden="true" />
            </label>
          ))}
        </div>
        <span key={value} className="rv-label">
          {labels[value]}
        </span>
        <label className="rv-note">
          <span>
            Feedback (optional)<small>{comment.length}/500</small>
          </span>
          <textarea
            rows={3}
            maxLength={500}
            value={comment}
            onChange={(e) => write(e.target.value)}
            placeholder="What went well or could be improved?"
          />
        </label>
        <p>
          Approved reviews go to your rider without your name. Leave out phone numbers and
          addresses.
        </p>
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={!rating || busy}>
          <Send size={16} />
          {busy ? 'Submitting…' : 'Submit review'}
        </button>
      </fieldset>
    </form>
  )
}
