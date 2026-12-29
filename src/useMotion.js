import { useEffect, useState } from 'react'

const media = window.matchMedia('(prefers-reduced-motion: reduce)')
const key = 'phoenixride-reduce-motion'

function localPreference() {
  try {
    return localStorage.getItem(key) === 'true'
  } catch {
    return false
  }
}

// Respect system preferences, even when they change while the page is open.
export function useMotion() {
  const [systemReduced, setSystemReduced] = useState(media.matches)
  const [localReduced, setLocalReduced] = useState(localPreference)
  const reduced = systemReduced || localReduced

  useEffect(() => {
    const update = () => setSystemReduced(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reduced)
    return () => document.documentElement.classList.remove('reduce-motion')
  }, [reduced])

  function toggle() {
    setLocalReduced(!localReduced)
    try {
      localStorage.setItem(key, String(!localReduced))
    } catch {
      // The control still works when local storage is unavailable.
    }
  }

  return { reduced, systemReduced, toggle }
}

// Only start animations on entry. Without the observer, everything stays visible.
export function useReveals(reduced) {
  useEffect(() => {
    if (reduced || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          entry.target.classList.add('entered')
          observer.unobserve(entry.target)
        }
      },
      { rootMargin: '0px 0px -12px' },
    )
    document.querySelectorAll('[data-reveal]:not(.entered)').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [reduced])
}
