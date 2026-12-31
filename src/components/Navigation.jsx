import { useEffect, useRef, useState } from 'react'
import {
  Building2,
  Headset,
  House,
  Layers,
  Package,
  Route,
  ScanLine,
  UserRound,
} from 'lucide-react'
import { navItems } from '../content.js'
import { useMarker, useSectionNavigation } from './useSectionNavigation.js'
import '../styles/navigation.css'

const icons = {
  home: House,
  services: Layers,
  'how-it-works': Route,
  tracking: ScanLine,
  corporate: Building2,
  contact: Headset,
}
const pages = navItems.filter(([id]) => id !== 'tracking')
const tracking = navItems.find(([id]) => id === 'tracking')
const menuItems = [...pages, tracking]
const compact = window.matchMedia('(max-width: 1080px)')

export function Brand() {
  return (
    <a href="#home" className="brand" aria-label="PhoenixRide home">
      <span className="brand-symbol">
        <img src="./images/phoenixride-logo.png" alt="" />
      </span>
      <span>
        Phoenix<span>Ride</span>
      </span>
    </a>
  )
}

// 01. Sticky navigation, section highlight and mobile disclosure
export function Header() {
  const header = useRef(null)
  const nav = useRef(null)
  const toggle = useRef(null)
  const [open, setOpen] = useState(false)
  const [preview, setPreview] = useState(null)
  const [mobile, setMobile] = useState(compact.matches)
  const { active, scrolled } = useSectionNavigation(header)
  const selected = preview || active
  useMarker(nav, selected)

  useEffect(() => {
    function reset() {
      setMobile(compact.matches)
      setOpen(false)
      setPreview(null)
    }
    compact.addEventListener('change', reset)
    return () => compact.removeEventListener('change', reset)
  }, [])

  useEffect(() => {
    if (!open) return
    function closeOutside(event) {
      if (!header.current.contains(event.target)) setOpen(false)
    }
    function escape(event) {
      if (event.key === 'Escape') {
        setOpen(false)
        toggle.current.focus({ preventScroll: true })
      }
    }
    document.addEventListener('focusin', closeOutside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('focusin', closeOutside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  function followLink(event) {
    const link = event.target.closest('a')
    if (!link) return
    setOpen(false)
    setPreview(null)
    // Transfer keyboard focus to the destination without delaying the native jump.
    if (event.detail === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
      const target = document.getElementById(link.hash.slice(1))
      if (target) {
        target.tabIndex = -1
        target.focus({ preventScroll: true })
      }
    }
  }

  const book = (
    <a
      className="btn nav-book"
      href="#delivery"
      aria-current={active === 'delivery' ? 'location' : undefined}
    >
      <Package size={19} aria-hidden="true" />
      Book a Delivery
    </a>
  )

  return (
    <header className="site-header" ref={header} data-scrolled={scrolled} data-open={open}>
      <div className="nav-surface">
        <div className="wrap bar" onClick={followLink}>
          <Brand />
          {mobile && book}
          <button
            type="button"
            ref={toggle}
            className="toggle"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls="navigation"
            onClick={() => setOpen(!open)}
          >
            <span aria-hidden="true" />
          </button>
          <nav
            id="navigation"
            aria-label="Main"
            ref={nav}
            inert={mobile && !open}
            onPointerLeave={() => setPreview(null)}
            onBlur={() => setPreview(null)}
          >
            <span className="nav-marker" aria-hidden="true" />
            {menuItems.map(([id, label], i) => {
              const Icon = icons[id]
              return (
                <a
                  key={id}
                  href={'#' + id}
                  className={id === 'tracking' ? 'nav-track' : undefined}
                  style={{ '--order': i }}
                  aria-current={active === id ? 'location' : undefined}
                  data-selected={selected === id ? '' : undefined}
                  onPointerEnter={(event) => {
                    if (!mobile && event.pointerType === 'mouse') setPreview(id)
                  }}
                  onFocus={(event) => {
                    if (!mobile && event.target.matches(':focus-visible')) setPreview(id)
                  }}
                >
                  <Icon size={19} aria-hidden="true" />
                  {label}
                </a>
              )
            })}
            <a
              className="nav-account"
              href="/customer/"
              aria-label="Customer account"
              title="Customer account"
            >
              <UserRound size={19} aria-hidden="true" />
              <span>My account</span>
            </a>
          </nav>
          {!mobile && book}
        </div>
      </div>
      <div className="nav-shade" aria-hidden="true" onClick={() => setOpen(false)} />
    </header>
  )
}
