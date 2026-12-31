import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Mail, MapPin, MessageCircle, Package, Phone, Send } from 'lucide-react'
import { Brand } from './Navigation.jsx'
import { navItems, services } from '../content.js'
import { contact } from '../delivery.js'
import '../styles/footer.css'

// 01. Keep the email link usable even if clipboard access is unavailable.
function FooterContact() {
  const email = useRef(null)
  const [feedback, setFeedback] = useState('')
  useEffect(() => {
    if (!feedback) return
    const timeout = setTimeout(() => setFeedback(''), 3000)
    return () => clearTimeout(timeout)
  }, [feedback])

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(contact.email)
      setFeedback('Email copied')
    } catch {
      if (!email.current) return
      window.getSelection()?.selectAllChildren(email.current)
      setFeedback('Select and copy the email address')
    }
  }

  return (
    <div className="footer-contact" data-reveal>
      <h2>Get in touch</h2>
      <address>
        <span>
          <MapPin aria-hidden="true" />
          Accra, Ghana
        </span>
        <div className="footer-email">
          <Mail aria-hidden="true" />
          <a ref={email} href={'mailto:' + contact.email}>
            {contact.email}
          </a>
          <button
            type="button"
            onClick={copyEmail}
            aria-label="Copy email address"
            title="Copy email address"
          >
            {feedback === 'Email copied' ? (
              <Check aria-hidden="true" />
            ) : (
              <Copy aria-hidden="true" />
            )}
          </button>
          <span role="status">{feedback}</span>
        </div>
        {contact.phone && (
          <a href={'tel:' + contact.phone}>
            <Phone aria-hidden="true" />
            {contact.phone}
          </a>
        )}
        {contact.whatsapp && (
          <a href={contact.whatsapp} target="_blank" rel="noreferrer">
            <MessageCircle aria-hidden="true" />
            WhatsApp
          </a>
        )}
        <a href="#contact">
          <Send aria-hidden="true" />
          Send a message
        </a>
      </address>
    </div>
  )
}

// 02. The decorative ride finishes at the pin and stays there.
function NightRide() {
  return (
    <div className="night-ride" data-reveal aria-hidden="true">
      <div className="ride-lane wrap">
        <img className="night-courier" src="./images/night-courier.svg" alt="" />
        <MapPin className="ride-stop" />
      </div>
    </div>
  )
}

// 03. Footer navigation and motion settings
export default function Footer({ motion, onSelect }) {
  return (
    <footer id="footer" className="site-footer">
      <div className="footer-grid wrap">
        <div className="footer-intro" data-reveal>
          <Brand />
          <p>You order now, we deliver faster.</p>
          <a className="btn" href="#delivery">
            <Package aria-hidden="true" />
            Book a Delivery
          </a>
        </div>
        <nav aria-label="Footer" data-reveal>
          <h2>Explore</h2>
          {navItems
            .filter(([id]) => id !== 'contact')
            .map(([id, label]) => (
              <a key={id} href={'#' + id}>
                {label}
              </a>
            ))}
          <a href="/customer/">Customer dashboard</a>
          <a href="/rider/">Rider login</a>
        </nav>
        <nav aria-label="Book a service" data-reveal>
          <h2>Our services</h2>
          {services.map(({ name }) => (
            <a key={name} href="#delivery" onClick={() => onSelect(name)}>
              {name}
            </a>
          ))}
        </nav>
        <FooterContact />
      </div>
      <NightRide />
      <div className="footer-base">
        <div className="wrap">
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
          <a className="back-top" href="#home">
            Back to top
          </a>
        </div>
      </div>
    </footer>
  )
}
