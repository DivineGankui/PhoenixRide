import { useState } from 'react'
import Route from './Route.jsx'
import { Check, Search } from 'lucide-react'
import { demoNumber, trackParcel, contact } from '../delivery.js'

export default function Tracking() {
  const [number, setNumber] = useState('')
  const [result, setResult] = useState(undefined)

  const [attempt, setAttempt] = useState(0)

  function lookup(value) {
    setAttempt((count) => count + 1)
    setNumber(value.trim().toUpperCase())
    setResult(trackParcel(value))
  }

  return (
    <section id="tracking" className="section">
      <div className="wrap split">
        <div data-reveal>
          <div className="eyebrow">Tracking demo</div>
          <h2>Track your delivery</h2>
          <p>
            Try the sample shipment below. For an update on an actual order,{' '}
            <a href={'mailto:' + contact.email}>contact PhoenixRide</a>.
          </p>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              lookup(number)
            }}
          >
            <label htmlFor="tracking-number">Tracking number</label>
            <div className="search">
              <input
                id="tracking-number"
                value={number}
                required
                placeholder={demoNumber}
                maxLength={50}
                onChange={(event) => {
                  setNumber(event.target.value)
                  setResult(undefined)
                }}
              />
              <button type="submit" className="btn">
                <Search />
                Track
              </button>
            </div>
          </form>
          <button className="demo" onClick={() => lookup(demoNumber)}>
            Try {demoNumber}
          </button>
        </div>
        <div className="status" data-reveal aria-live="polite">
          <Route key={attempt} active={Boolean(result)} />
          {result ? (
            <>
              <strong>{result.route}</strong>
              <small>Sample shipment · {result.number}</small>
              <ol key={attempt}>
                {result.steps.map((step, i) => (
                  <li
                    key={step}
                    style={{ '--order': i }}
                    aria-current={i === result.currentStep ? 'step' : undefined}
                  >
                    <span>{i < result.currentStep && <Check size={15} />}</span>
                    {step}
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <>
              <h3>{result === null ? 'No matching sample' : 'Delivery status'}</h3>
              <p>
                {result === null
                  ? 'Only ' + demoNumber + ' works in this demo.'
                  : 'Use the sample number to see the journey from Accra to East Legon.'}
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
