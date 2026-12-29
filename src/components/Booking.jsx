import { useState, useRef } from 'react'
import { ChevronDown, Copy, Mail, MessageCircle, Pencil } from 'lucide-react'
import { services } from '../content.js'
import { contact, prepareRequest, validateRequest } from '../delivery.js'

const fields = [
  ['name', 'Full name', 'Your full name', 'name'],
  ['phone', 'Phone number', '059 123 4567', 'tel'],
  ['pickup', 'Pickup location', 'Address or landmark'],
  ['destination', 'Destination', 'Drop-off address'],
]

function Review({ draft, onEdit }) {
  const [feedback, setFeedback] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(draft.message)
      setFeedback('Request copied.')
    } catch {
      setFeedback('Select and copy the message above to send it manually.')
    }
  }
  return (
    <section className="review">
      <h3>Review your request</h3>
      <p>
        Send this message to PhoenixRide to request a quote. Your delivery is booked only once our
        team confirms it.
      </p>
      <pre>{draft.message}</pre>
      <div className="actions">
        {draft.whatsapp && (
          <a className="btn" href={draft.whatsapp} target="_blank" rel="noreferrer">
            <MessageCircle />
            Open WhatsApp
          </a>
        )}
        <a className="btn" href={draft.email}>
          <Mail />
          Open email app
        </a>
        <button onClick={copy}>
          <Copy />
          Copy request
        </button>
        <button onClick={onEdit}>
          <Pencil />
          Edit details
        </button>
      </div>
      <p role="status">{feedback}</p>
      <p>You can also send the message directly to {contact.email}.</p>
    </section>
  )
}

export default function Booking({ service, onSelect }) {
  const [errors, setErrors] = useState({})
  const [draft, setDraft] = useState(null)
  const section = useRef(null)
  const reviewing = draft && draft.type === service

  function show(next) {
    setDraft(next)
    requestAnimationFrame(() => {
      section.current.scrollIntoView()
      section.current.querySelector(next ? '.review .btn' : 'input').focus({ preventScroll: true })
    })
  }
  function review(event) {
    event.preventDefault()
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form))
    const problems = validateRequest(data)
    setErrors(problems)
    const first = Object.keys(problems)[0]
    if (first) return form.elements.namedItem(first).focus()
    show({ ...prepareRequest(data), type: data.type })
  }
  function field(name) {
    return {
      name,
      required: true,
      'aria-invalid': Boolean(errors[name]),
      'aria-describedby': errors[name] ? name + '-error' : undefined,
    }
  }
  function error(name) {
    return (
      errors[name] && (
        <small id={name + '-error'} role="alert">
          {errors[name]}
        </small>
      )
    )
  }

  return (
    <section id="delivery" ref={section} className="section">
      <div className="wrap split">
        <div data-reveal>
          <div className="eyebrow">Book a delivery</div>
          <h2>Ready to send something?</h2>
          <p>
            Fill in your details, then review and send your request by{' '}
            {contact.whatsapp ? 'WhatsApp or email' : 'email'}. We’ll confirm the cost and pickup
            time with you.
          </p>
        </div>
        <div className="booking" data-reveal>
          <ol className="booking-stages" aria-label="Request steps">
            <li aria-current={!reviewing ? 'step' : undefined}>Delivery details</li>
            <li aria-current={reviewing ? 'step' : undefined}>Review</li>
          </ol>
          <form
            noValidate
            hidden={Boolean(reviewing)}
            onSubmit={review}
            onChange={(event) => {
              setDraft(null)
              setErrors({ ...errors, [event.target.name]: '' })
            }}
          >
            {fields.map(([name, label, placeholder, auto]) => (
              <label key={name}>
                {label}
                <input
                  {...field(name)}
                  maxLength={100}
                  type={name === 'phone' ? 'tel' : 'text'}
                  autoComplete={auto}
                  placeholder={placeholder}
                />
                {error(name)}
              </label>
            ))}
            <label>
              Delivery type
              <span className="select">
                <select
                  {...field('type')}
                  value={service}
                  onChange={(event) => onSelect(event.target.value)}
                >
                  <option value="">Select a service</option>
                  {services.map(({ name }) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
                <ChevronDown />
              </span>
              {error('type')}
            </label>
            <label>
              Package (optional)
              <input name="package" maxLength={80} placeholder="Documents, clothes, food" />
            </label>
            <label className="full">
              Notes (optional)
              <textarea
                name="notes"
                maxLength={250}
                rows={3}
                placeholder="Timing, directions or special instructions"
              />
            </label>
            <button type="submit" className="btn full">
              Review request
            </button>
          </form>
          {reviewing && <Review draft={draft} onEdit={() => show(null)} />}
        </div>
      </div>
    </section>
  )
}
