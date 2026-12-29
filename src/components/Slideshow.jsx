import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'

const photos = [
  ['courier', 'PhoenixRide courier riding through Accra'],
  ['packing', 'Shop owner preparing a parcel'],
  ['handover', 'Courier handing a parcel to a customer'],
]

// The visible progress bar drives the slideshow. Pausing it preserves elapsed time.
export default function Slideshow({ reduced }) {
  const [current, setCurrent] = useState(0)
  const [paused, setPaused] = useState(false)
  const [offscreen, setOffscreen] = useState(false)
  const [hidden, setHidden] = useState(document.hidden)
  const controls = useRef(null)
  const stopped = paused || reduced || offscreen || hidden

  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    const observer =
      'IntersectionObserver' in window
        ? new IntersectionObserver(([entry]) => setOffscreen(!entry.isIntersecting))
        : null
    observer?.observe(controls.current.closest('.hero'))
    return () => {
      observer?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  function select(index) {
    setCurrent(index)
    setPaused(true)
  }

  return (
    <>
      <div className="scenes" aria-hidden="true">
        {photos.map(([id], i) => (
          <img
            key={id}
            alt=""
            src={'./images/' + id + '.webp'}
            className={'hero-photo ' + id + (current === i ? ' selected' : '')}
            fetchPriority={i === 0 ? 'high' : 'low'}
          />
        ))}
      </div>
      <div
        className={paused ? 'scene-controls paused' : 'scene-controls'}
        role="group"
        aria-label="Delivery photos"
        ref={controls}
      >
        {photos.map(([id, description], i) => (
          <button
            key={id}
            type="button"
            aria-label={description}
            aria-pressed={current === i}
            className="photo-choice"
            onClick={() => select(i)}
          >
            <span>
              {current === i && (
                <i
                  style={{ animationPlayState: stopped ? 'paused' : 'running' }}
                  onAnimationEnd={() => {
                    if (!stopped) setCurrent((i + 1) % photos.length)
                  }}
                />
              )}
            </span>
          </button>
        ))}
        {!reduced && (
          <button
            type="button"
            className="playback"
            aria-label={paused ? 'Play slideshow' : 'Pause slideshow'}
            onClick={() => setPaused(!paused)}
          >
            {paused ? (
              <Play size={14} fill="currentColor" />
            ) : (
              <Pause size={14} fill="currentColor" />
            )}
          </button>
        )}
      </div>
    </>
  )
}
