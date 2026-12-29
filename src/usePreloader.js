import { useLayoutEffect } from 'react'

// 01. Show one brief introduction per full homepage load.
const INTRO_MS = 1350
const MAX_WAIT_MS = 3000
const EXIT_MS = 320

export function usePreloader(reduced) {
  useLayoutEffect(() => startPreloader(reduced), [reduced])
}

export function startPreloader(reduced) {
  const intro = document.getElementById('ride-intro')
  if (!intro) return

  const directLink = location.hash && location.hash !== '#home'
  if (reduced || directLink) {
    intro.remove()
    return
  }

  let disposed = false
  let ready = false
  let minimumElapsed = false
  let exitTimer
  const start = Number(intro.dataset.start) || 0
  const remaining = (ms) => Math.max(0, start + ms - performance.now())

  // 02. Release the page immediately when skipped, or after the opening beat.
  function dismiss() {
    if (disposed || intro.classList.contains('leaving')) return
    stopWaiting()
    intro.classList.add('leaving')
    exitTimer = setTimeout(() => intro.remove(), EXIT_MS)
  }
  function onKey(event) {
    if (event.key === 'Escape' || event.key === 'Tab') dismiss()
  }

  // 03. Wait only for the first photo and logo, never the full slideshow.
  const logo = intro.querySelector('img')
  const cover = document.querySelector('.hero-photo.courier')
  Promise.allSettled([logo?.decode?.(), cover?.decode?.()]).then(([brand]) => {
    if (disposed) return
    if (brand.status === 'rejected') logo?.closest('.intro-rider')?.remove()
    ready = true
    if (minimumElapsed) dismiss()
  })
  const minimum = setTimeout(() => {
    minimumElapsed = true
    if (ready) dismiss()
  }, remaining(INTRO_MS))
  const deadline = setTimeout(dismiss, remaining(MAX_WAIT_MS))
  intro.addEventListener('click', dismiss)
  window.addEventListener('keydown', onKey)
  window.addEventListener('hashchange', dismiss)

  function stopWaiting() {
    disposed = true
    clearTimeout(minimum)
    clearTimeout(deadline)
    intro.removeEventListener('click', dismiss)
    window.removeEventListener('keydown', onKey)
    window.removeEventListener('hashchange', dismiss)
  }

  // 04. Clean up on remount, including React Strict Mode during development.
  return () => {
    stopWaiting()
    clearTimeout(exitTimer)
    intro.classList.remove('leaving')
  }
}
