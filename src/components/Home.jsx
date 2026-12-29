import Slideshow from './Slideshow.jsx'
import {
  Headset,
  Timer,
  ShieldCheck,
  MapPinned,
  Package,
  ScanLine,
  Check,
  ClipboardList,
  Motorbike,
  PackageCheck,
} from 'lucide-react'
import { services, corporateService } from '../content.js'

const benefits = [
  [Timer, 'Same-day delivery', 'For urgent orders'],
  [ShieldCheck, 'Safe handling', 'From pickup to drop-off'],
  [MapPinned, 'Nationwide coverage', 'Across Ghana'],
  [Headset, '24/7 support', 'Here when you need us'],
]

export function Hero({ reduced }) {
  return (
    <>
      <section id="home" className="hero">
        <div className="wrap">
          <div className="hero-content">
            <div className="eyebrow">
              <span className="flag" aria-hidden="true">
                ★
              </span>{' '}
              Accra, Ghana
            </div>
            <h1>
              <span>You order now,</span>
              <span>we deliver faster.</span>
            </h1>
            <p>
              From parcels and documents to meals and online orders, we deliver across Ghana with
              speed and care.
            </p>
            <div className="actions">
              <a href="#delivery" className="btn">
                <Package />
                Book a Delivery
              </a>
              <a href="#tracking" className="btn outline">
                <ScanLine />
                Track Delivery
              </a>
            </div>
            <Slideshow reduced={reduced} />
          </div>
        </div>
      </section>
      <ul className="wrap benefits">
        {benefits.map(([Icon, title, detail]) => (
          <li data-reveal key={title}>
            <span className="icon">
              <Icon />
            </span>
            <div>
              <strong>{title}</strong>
              <small>{detail}</small>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

export function Services({ onSelect }) {
  return (
    <section id="services" className="wrap section">
      <div data-reveal className="center">
        <div className="eyebrow">Our services</div>
        <h2>What we deliver</h2>
      </div>
      <div className="services">
        {services.map(({ icon: Icon, name, description }) => (
          <article data-reveal key={name}>
            <Icon className="accent" size={32} />
            <h3>{name}</h3>
            <p>{description}</p>
            {name === corporateService ? (
              <a href="#corporate">Explore business options</a>
            ) : (
              <a href="#delivery" onClick={() => onSelect(name)} aria-label={'Request ' + name}>
                {name === 'International Delivery' ? 'Request a quote' : 'Book this service'}
              </a>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}

const steps = [
  [
    ClipboardList,
    'Request a delivery',
    'Choose a service and share the pickup and drop-off locations. Our team will confirm the price and timing.',
  ],
  [
    Motorbike,
    'Meet your rider',
    'Have your package ready for collection at the agreed pickup point.',
  ],
  [
    PackageCheck,
    'Receive your package',
    'Your rider delivers the item to the recipient at the address you provided.',
  ],
]

export function HowItWorks() {
  return (
    <section id="how-it-works" className="section">
      <div className="wrap">
        <div data-reveal>
          <div className="eyebrow">How it works</div>
          <h2>From pickup to doorstep</h2>
        </div>
        <ol className="steps">
          {steps.map(([Icon, title, text]) => (
            <li data-reveal key={title}>
              <span className="icon">
                <Icon />
              </span>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export function Corporate({ onSelect }) {
  return (
    <section className="wrap section split" id="corporate">
      <div data-reveal>
        <div className="eyebrow">Corporate delivery</div>
        <h2>Deliver for your business</h2>
        <p>
          Tell us how often you ship, how many orders you send and where they need to go. We’ll help
          you plan a pickup schedule.
        </p>
        <a className="btn" href="#delivery" onClick={() => onSelect(corporateService)}>
          Request a business quote
        </a>
      </div>
      <ul className="checklist">
        {[
          'Recurring pickups',
          'Bulk order dispatch',
          'Flexible delivery options',
          'Dedicated business support',
        ].map((text) => (
          <li data-reveal key={text}>
            <Check />
            {text}
          </li>
        ))}
      </ul>
    </section>
  )
}
