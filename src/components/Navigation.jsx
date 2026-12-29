import { useEffect, useRef, useState } from 'react'
import { Mail, MapPin, Menu, MessageCircle, Phone, X } from 'lucide-react'
import { navItems } from '../content.js'
import { contact } from '../delivery.js'

function Brand() {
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

export function Header() {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState('home')
  const header = useRef(null)
  const toggle = useRef(null)

  useEffect(() => {
    const sections = document.querySelectorAll('main section[id], footer')
    function updateActive() {
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
      const current = [...sections]
        .filter(
          (section) => section.getBoundingClientRect().top <= header.current.offsetHeight + 32,
        )
        .at(-1)
      setActive(atEnd ? 'contact' : current?.id || 'home')
    }
    updateActive()
    window.addEventListener('scroll', updateActive, { passive: true })
    window.addEventListener('resize', updateActive)
    return () => {
      window.removeEventListener('scroll', updateActive)
      window.removeEventListener('resize', updateActive)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    function closeOutside(event) {
      if (!header.current.contains(event.target)) setOpen(false)
    }
    function escape(event) {
      if (event.key === 'Escape') {
        setOpen(false)
        toggle.current.focus()
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return (
    <header ref={header}>
      <div
        className="wrap bar"
        onClick={(event) => {
          if (event.target.closest('a')) setOpen(false)
        }}
      >
        <Brand />
        <button
          ref={toggle}
          className="toggle"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          aria-controls="navigation"
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
        <nav id="navigation" className={open ? 'open' : ''} aria-label="Main">
          {navItems.map(([id, label]) => (
            <a key={id} href={'#' + id} aria-current={active === id ? 'location' : undefined}>
              {label}
            </a>
          ))}
        </nav>
        <a className="btn nav-book" href="#delivery">
          Book a Delivery
        </a>
      </div>
    </header>
  )
}

export function Footer({ motion }) {
  return (
    <footer id="contact">
      <div className="wrap">
        <div className="footer-grid">
          <div data-reveal>
            <Brand />
            <p>You order now, we deliver faster.</p>
          </div>
          <div data-reveal>
            <h2>Explore</h2>
            {navItems.slice(1, 5).map(([id, label]) => (
              <a key={id} href={'#' + id}>
                {label}
              </a>
            ))}
          </div>
          <div data-reveal>
            <h2>Contact PhoenixRide</h2>
            <a href={'mailto:' + contact.email}>
              <Mail />
              {contact.email}
            </a>
            {contact.phone && (
              <a href={'tel:' + contact.phone}>
                <Phone />
                {contact.phone}
              </a>
            )}
            {contact.whatsapp && (
              <a href={contact.whatsapp} target="_blank" rel="noreferrer">
                <MessageCircle />
                WhatsApp
              </a>
            )}
            <span>
              <MapPin />
              Accra, Ghana
            </span>
          </div>
        </div>
        <div className="copyright">
          <span>© {new Date().getFullYear()} PhoenixRide. All rights reserved.</span>
          {motion.systemReduced ? (
            <span>Reduced motion enabled on this device</span>
          ) : (
            <button
              type="button"
              className="motion-toggle"
              role="switch"
              aria-checked={motion.reduced}
              onClick={motion.toggle}
            >
              Reduce motion <span aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </footer>
  )
}
