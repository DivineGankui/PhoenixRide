import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { BellRing, PackageCheck, CircleX, X } from 'lucide-react'
import './tracking-notice.css'

// No account or device storage needed. Only display the current public milestone.
export default function TrackingNotice({ order, dismiss }) {
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused) return
    const timer = setTimeout(dismiss, 10000)
    return () => clearTimeout(timer)
  }, [paused, order.status, dismiss])

  const Icon = order.cancelled ? CircleX : order.final ? PackageCheck : BellRing
  return createPortal(
    <div
      className="tracking-notice"
      key={order.status}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={(e) => setPaused(e.currentTarget.contains(document.activeElement))}
      onFocus={() => setPaused(true)}
      onBlur={(e) => setPaused(e.currentTarget.contains(e.relatedTarget))}
    >
      <a href="#tracking" onClick={dismiss}>
        <span>
          <Icon size={22} aria-hidden="true" />
        </span>
        <div>
          <small>Delivery update</small>
          <strong>{order.status}</strong>
        </div>
      </a>
      <button aria-label="Dismiss delivery update" onClick={dismiss}>
        <X size={18} />
      </button>
    </div>,
    document.body,
  )
}
