import { useState, useRef } from 'react'
import { ChevronDown, Mail, MessageCircle, Phone, MapPin, Copy, MailOpen } from 'lucide-react'
import { contact } from '../delivery.js'
import { prepareEnquiry, topics } from './enquiry.js'

// A small illustration of the Accra skyline and Independence Arch.
function Skyline() {
  return (
    <svg className="skyline" aria-hidden="true" viewBox="0 0 510 155" fill="none">
      <circle cx="355" cy="87" r="65" fill="#ffe6d7" />
      <g stroke="#a4b4c7" strokeWidth="2" strokeLinejoin="round" fill="#f2f6fa">
        <path d="M12 144V98h28v19h21V81h38v34h12V96h24v48m207 0V90h18V70h26v41h31V93h32v24h22v27" />
        <path
          d="M68 144V65h17V46h12v19h15v79m171 0V76q11-34 47-56v124m-28 0V62l28-42m-46 65h45m-45 16h45m-45 16h45"
          fill="#e0e9f2"
        />
        <path
          d="M143 144V91h-5v-9l62-18 62 18v9h-5v53h-28v-33q-29-35-58 0v33z"
          fill="#fff4ec"
          stroke="#ed8252"
        />
        <path d="M139 91h123m-106 4v48m88-48v48" stroke="#ed8252" />
        <path d="M3 145h499" strokeLinecap="round" />
      </g>
      <path fill="#18273c" d="m200 42 3 8h9l-7 5 3 9-8-5-8 5 3-9-7-5h9z" />
      <path
        className="city-route"
        stroke="#e4561b"
        strokeDasharray="5 7"
        strokeLinecap="round"
        strokeWidth="2.5"
        d="M40 87Q72 0 142 28C218 59 236-8 276 43S382 108 437 70"
      />
      <circle cx="40" cy="87" r="6" fill="#ed4a0d" />
      <g className="city-pin">
        <path fill="#fa5a17" d="M437 75s-22-26-22-39a22 22 0 0 1 44 0q0 13-22 39" />
        <circle cx="437" cy="36" r="9" fill="white" />
      </g>
    </svg>
  )
}

export default function Contact() {
  const [feedback, setFeedback] = useState('')
  const [manual, setManual] = useState('')
  const fallback = useRef(null)

  function resetFeedback() {
    setFeedback('')
    setManual('')
  }

  async function compose(event) {
    event.preventDefault()
    const form = event.currentTarget
    const { draft, text } = prepareEnquiry(Object.fromEntries(new FormData(form)))
    resetFeedback()
    if (event.nativeEvent.submitter?.value === 'copy') {
      try {
        await navigator.clipboard.writeText(text)
        setFeedback('Message copied. Paste it into an email to ' + contact.email + '.')
      } catch {
        setManual(text)
        setFeedback('Select and copy your message below.')
        requestAnimationFrame(() => fallback.current?.select())
      }
      return
    }
    setFeedback('Send the draft in your email app. If it didn’t open, copy the message instead.')
    window.location.href = draft
  }

  return (
    <section
      id="contact"
      className="section wrap contact-section"
      aria-labelledby="contact-heading"
    >
      <div className="contact-copy" data-reveal>
        <div className="eyebrow">Contact us</div>
        <h2 id="contact-heading">How can we help?</h2>
        <p>
          Ask about a pickup, an order in transit or regular deliveries. For an existing order,
          include your tracking number.
        </p>
        <address>
          <a href={'mailto:' + contact.email}>
            <span className="icon">
              <Mail aria-hidden="true" />
            </span>
            <span>
              Email us<strong>{contact.email}</strong>
            </span>
          </a>
          {contact.phone && (
            <a href={'tel:' + contact.phone}>
              <span className="icon">
                <Phone aria-hidden="true" />
              </span>
              <span>
                Call us<strong>{contact.phone}</strong>
              </span>
            </a>
          )}
          {contact.whatsapp && (
            <a href={contact.whatsapp} target="_blank" rel="noreferrer">
              <span className="icon">
                <MessageCircle aria-hidden="true" />
              </span>
              <strong>Chat on WhatsApp</strong>
            </a>
          )}
          <div>
            <span className="icon">
              <MapPin aria-hidden="true" />
            </span>
            <span>
              Based in<strong>Accra, Ghana</strong>
            </span>
          </div>
        </address>
        <Skyline />
      </div>
      <form data-reveal className="enquiry" onSubmit={compose} onInput={resetFeedback}>
        <h3>Write to PhoenixRide</h3>
        <div className="enquiry-fields">
          <label>
            Full name
            <input
              type="text"
              name="name"
              autoComplete="name"
              required
              pattern=".*\S.*"
              maxLength={80}
              placeholder="Your full name"
            />
          </label>
          <label>
            Email address
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              maxLength={120}
              placeholder="you@example.com"
            />
          </label>
        </div>
        <label>
          Topic
          <span className="select">
            <select name="topic">
              {topics.map((topic) => (
                <option key={topic}>{topic}</option>
              ))}
            </select>
            <ChevronDown aria-hidden="true" />
          </span>
        </label>
        <label>
          Message
          <textarea
            name="message"
            rows={4}
            required
            maxLength={600}
            placeholder="Tell us what you need…"
            onChange={(event) => {
              const input = event.target
              input.setCustomValidity(input.value.trim() ? '' : 'Please enter your message.')
            }}
          />
        </label>
        <div className="actions">
          <button type="submit" value="email" className="btn">
            <MailOpen aria-hidden="true" />
            Open email app
          </button>
          <button type="submit" value="copy" className="copy-enquiry">
            <Copy size={18} aria-hidden="true" />
            Copy message
          </button>
        </div>
        <p role="status">{feedback || 'You’ll review and send the message in your email app.'}</p>
        {manual && (
          <textarea aria-label="Message to copy" ref={fallback} rows={5} value={manual} readOnly />
        )}
      </form>
    </section>
  )
}
