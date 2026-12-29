import { useState } from 'react'
import { CalendarDays, Layers, Headset, Plus, BriefcaseBusiness } from 'lucide-react'
import { corporateService } from '../content.js'

const options = [
  [
    CalendarDays,
    'Recurring pickups',
    'Tell us which days you ship, your preferred pickup times and where your orders are collected.',
  ],
  [
    Layers,
    'Bulk dispatches',
    'Sending several orders at once? Include the number of parcels and the delivery areas so we can plan the drop-offs.',
  ],
  [
    Headset,
    'Dedicated business support',
    'Share your delivery deadlines and any special handling needs. Our team will discuss the options with you.',
  ],
]

export default function Corporate({ onSelect }) {
  const [open, setOpen] = useState(0)
  return (
    <section id="corporate" className="section wrap business" aria-labelledby="corporate-heading">
      <div className="business-photo" data-reveal>
        <img
          src="./images/packing.webp"
          loading="lazy"
          alt="A shop owner sealing an order for PhoenixRide pickup"
        />
      </div>
      <div className="business-copy" data-reveal>
        <div className="eyebrow">Corporate delivery</div>
        <h2 id="corporate-heading">Deliveries that fit your business</h2>
        <p>From weekly document runs to daily shop orders, plan pickups around your working day.</p>
        <div className="business-options">
          {options.map(([Icon, label, description], index) => {
            const expanded = open === index
            return (
              <div className="business-option" key={label}>
                <h3>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={'option-' + index}
                    onClick={() => setOpen(expanded ? null : index)}
                  >
                    <Icon size={22} aria-hidden="true" />
                    {label}
                    <Plus className="option-toggle" size={20} aria-hidden="true" />
                  </button>
                </h3>
                <div className="option-details" id={'option-' + index} aria-hidden={!expanded}>
                  <div>
                    <p>{description}</p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
        <a className="btn" href="#delivery" onClick={() => onSelect(corporateService)}>
          <BriefcaseBusiness aria-hidden="true" />
          Request a business quote
        </a>
      </div>
    </section>
  )
}
