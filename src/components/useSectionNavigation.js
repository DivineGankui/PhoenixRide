import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// Near the footer two destinations can occupy the same final scroll position.
export function currentSection(sections, headerHeight, atEnd, hash) {
  if (atEnd) {
    const booking = sections.find((section) => section.id === 'delivery')
    if (hash === '#delivery' && booking?.getBoundingClientRect().top >= headerHeight - 2)
      return 'delivery'
    return 'contact'
  }
  const current = sections.findLast(
    (section) => section.getBoundingClientRect().top <= headerHeight + 32,
  )
  return current?.id || 'home'
}

// Keep native links, browser history, and the highlighted section in sync.
export function useSectionNavigation(header) {
  const [active, setActive] = useState('home')
  const [scrolled, setScrolled] = useState(false)
  const pending = useRef(null)

  useEffect(() => {
    const sections = [...document.querySelectorAll('main > section[id], footer#contact')]
    let frame
    let settle

    function measure() {
      setScrolled(window.scrollY > 12)
      if (pending.current) return

      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
      setActive(currentSection(sections, header.current.offsetHeight, atEnd, location.hash))
    }

    function update() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
      if (!pending.current) return
      clearTimeout(settle)
      settle = setTimeout(() => {
        pending.current = null
        measure()
      }, 140)
    }

    // Hold the destination during a long smooth scroll to avoid flashing intermediate links.
    function followHash() {
      const id = location.hash.slice(1)
      if (sections.some((section) => section.id === id)) {
        pending.current = id
        setActive(id)
      }
      update()
    }

    const observer = new ResizeObserver(update)
    observer.observe(document.body)
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    window.addEventListener('hashchange', followHash)
    followHash()
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(settle)
      observer.disconnect()
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      window.removeEventListener('hashchange', followHash)
    }
  }, [])

  return { active, scrolled }
}

// Measure the real link size, including changes after the local fonts load.
export function useMarker(nav, selected) {
  useLayoutEffect(() => {
    const links = nav.current
    const item = links.querySelector('[data-selected]')
    if (!item) return
    function align() {
      links.style.setProperty('--marker-left', item.offsetLeft + 'px')
      links.style.setProperty('--marker-width', item.offsetWidth + 'px')
    }
    align()
    const observer = new ResizeObserver(align)
    observer.observe(links)
    observer.observe(item)
    return () => observer.disconnect()
  }, [nav, selected])
}
