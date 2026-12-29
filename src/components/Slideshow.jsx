import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { keyIndex, slideIndex, swipeStep } from './heroControls.js'

const photos = [
  { id: 'courier', label: 'PhoenixRide courier riding through Accra' },
  { id: 'packing', label: 'Shop owner preparing a parcel' },
  { id: 'handover', label: 'Courier handing a parcel to a customer' },
]

// Only the photo layer changes. The heading and links stay in the same place.
export default function Slideshow({ reduced, children }) {
  const hero = useRef(null)
  const touch = useRef(null)
  const choices = useRef([])
  const [slides, setSlides] = useState(photos)
  const [selected, setSelected] = useState(photos[0].id)
  const [paused, setPaused] = useState(false)
  const [offscreen, setOffscreen] = useState(false)
  const [hidden, setHidden] = useState(document.hidden)
  const current = Math.max(
    0,
    slides.findIndex((photo) => photo.id === selected),
  )
  const stopped = paused || reduced || offscreen || hidden || slides.length < 2

  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    const observer =
      'IntersectionObserver' in window
        ? new IntersectionObserver(([entry]) => setOffscreen(!entry.isIntersecting))
        : null
    observer?.observe(hero.current)
    return () => {
      observer?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  function select(index) {
    setSelected(slides[index].id)
    setPaused(true)
  }

  function handleKey(event, index) {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const next = keyIndex(event.key, index, slides.length)
    if (next === null) return
    event.preventDefault()
    select(next)
    choices.current[next]?.focus({ preventScroll: true })
  }

  function startSwipe(event) {
    touch.current =
      event.touches.length === 1 && !event.target.closest('button, a') ? event.touches[0] : null
  }

  function finishSwipe(event) {
    const step = swipeStep(touch.current, event.changedTouches[0])
    touch.current = null
    if (step && slides.length > 1) select(slideIndex(current, step, slides.length))
  }

  return (
    <section
      id="home"
      className="hero"
      aria-labelledby="hero-heading"
      ref={hero}
      onTouchStart={startSwipe}
      onTouchEnd={finishSwipe}
      onTouchCancel={() => {
        touch.current = null
      }}
      data-stopped={stopped}
    >
      <div className="scenes" aria-hidden="true">
        <div className="photo-layer">
          {slides.map(({ id }, index) => (
            <div className={'hero-frame ' + id + (current === index ? ' selected' : '')} key={id}>
              <img
                className={'hero-photo ' + id}
                src={'./images/' + id + '.webp'}
                alt=""
                fetchPriority={id === 'courier' ? 'high' : 'low'}
                onError={() => setSlides((list) => list.filter((photo) => photo.id !== id))}
              />
            </div>
          ))}
        </div>
      </div>
      <div className="wrap hero-layout">
        <div className="hero-content">{children}</div>
        {slides.length > 1 ? (
          <div className="scene-controls" role="group" aria-label="Delivery photos">
            {slides.map(({ id, label }, index) => (
              <button
                key={id}
                className="photo-choice"
                type="button"
                aria-pressed={current === index}
                aria-label={label}
                ref={(element) => {
                  choices.current[index] = element
                }}
                onClick={() => select(index)}
                onKeyDown={(event) => handleKey(event, index)}
              >
                <img className={id} alt="" src={'./images/' + id + '.webp'} />
              </button>
            ))}
            {!reduced && (
              <button
                type="button"
                className="playback"
                aria-label={paused ? 'Play slideshow' : 'Pause slideshow'}
                onClick={() => setPaused((value) => !value)}
              >
                {/* The progress ring is the playback clock. Pause and resume share one timeline. */}
                <svg className="scene-clock" aria-hidden="true" viewBox="0 0 48 48" fill="none">
                  <circle cx="24" cy="24" r="22" stroke="#ffffff70" strokeWidth="2" />
                  <circle
                    key={slides[current].id}
                    className="clock-progress"
                    pathLength="100"
                    cx="24"
                    cy="24"
                    r="22"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    onAnimationEnd={() => {
                      if (!stopped) setSelected(slides[slideIndex(current, 1, slides.length)].id)
                    }}
                  />
                </svg>
                {paused ? (
                  <Play size={16} fill="currentColor" aria-hidden="true" />
                ) : (
                  <Pause size={16} fill="currentColor" aria-hidden="true" />
                )}
              </button>
            )}
          </div>
        ) : slides.length === 1 ? (
          <div className="photo-space" aria-hidden="true" />
        ) : null}
      </div>
    </section>
  )
}
