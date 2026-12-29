import { useRef, useEffect } from 'react'
import { X } from 'lucide-react'
export function Badge({ status, labels }) {
  return (
    <span className={'badge ' + status}>
      <i />
      {status === 'received' ? 'New request' : labels[status]}
    </span>
  )
}

// Native modal semantics provide keyboard focus containment and restoration.
export function Dialog({ title, close, busy, children }) {
  const box = useRef(null)
  useEffect(() => {
    const node = box.current
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={box}
      aria-labelledby="panel-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
      onClick={(e) => {
        if (!busy && e.target === box.current) close()
      }}
    >
      <div className="drawer">
        <div className="drawer-top">
          <h2 id="panel-title">{title}</h2>
          <button className="icon-btn" aria-label="Close" disabled={busy} onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
