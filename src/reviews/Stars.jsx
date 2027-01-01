import { Star } from 'lucide-react'
import './reviews.css'

export const levels = [1, 2, 3, 4, 5]

export default function Stars({ value }) {
  return (
    <span
      className="rv-stars"
      role="img"
      aria-label={value ? value + ' out of 5 stars' : 'Not yet rated'}
    >
      {levels.map((n) => (
        <span key={n} aria-hidden="true">
          <Star size={17} fill="currentColor" />
          <i style={{ width: Math.max(0, Math.min(1, value - n + 1)) * 100 + '%' }}>
            <Star size={17} fill="currentColor" />
          </i>
        </span>
      ))}
    </span>
  )
}
