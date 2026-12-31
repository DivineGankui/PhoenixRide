import { useState } from 'react'
import {
  Calculator,
  CircleDollarSign,
  LoaderCircle,
  MapPinned,
  Route,
  Save,
  Undo2,
  ArrowRight,
  Tags,
  ChevronDown,
} from 'lucide-react'
import { request, displayTime } from '../dispatch/api.js'
import { FareCard } from './Fare.jsx'
import { preview, routes, zones } from './preview.js'
import './pricing.css'

const tabs = [
  ['Service fees', Tags],
  ['Route fees', Route],
  ['Areas', MapPinned],
]

function Choice({ label, options, value, change }) {
  return (
    <label>
      {label}
      <span>
        <select value={value} onChange={(e) => change(e.target.value)}>
          {options.map((key) => (
            <option key={key}>{key}</option>
          ))}
        </select>
        <ChevronDown size={16} />
      </span>
    </label>
  )
}

export default function Pricing({ data, refresh }) {
  const [tab, setTab] = useState(0)
  const [draft, setDraft] = useState(null)
  const [saved, setSaved] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [service, choose] = useState(data.services[0])
  const [from, setFrom] = useState('A')
  const [to, setTo] = useState('B')
  const current = saved && Number(saved.version) > Number(data.rates.version) ? saved : data.rates
  const { settings, version } = draft || current
  const changed = draft && current.version !== version
  const amount = preview(settings, service, from, to)
  function update(key, value) {
    setError('')
    setDraft({ version, settings: { ...settings, [key]: value } })
  }
  function reset() {
    setDraft(null)
    setError('')
  }
  async function save() {
    if (!draft || busy || changed) return
    setBusy(true)
    setError('')
    try {
      const next = await request('pricing/', { version, ...settings })
      setSaved(next)
      reset()
      refresh('Pricing saved for new delivery requests.')
    } catch (err) {
      setError(err.message)
      refresh()
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="pricing">
      <div className="rates-heading">
        <div>
          <h2>Delivery pricing</h2>
          <p>
            {current.updated
              ? 'Saved ' + displayTime(current.updated) + ' GMT'
              : 'Start with sample rates, then set your own prices.'}
          </p>
        </div>
        <div>
          {draft && (
            <button className="outline" disabled={busy} onClick={reset}>
              <Undo2 />
              {changed ? 'Load latest' : 'Discard'}
            </button>
          )}
          <button className="primary" onClick={save} disabled={!draft || busy || changed}>
            {busy ? <LoaderCircle className="spin" /> : <Save />} Save rates
          </button>
        </div>
      </div>
      {(error || changed) && (
        <p role="alert">
          {changed
            ? 'Another staff member updated the rates. Select Load latest to replace your draft.'
            : error}
        </p>
      )}
      <div className="rate-columns">
        <section className="rate-editor surface">
          <div className="rate-tabs">
            {tabs.map(([title, Icon], i) => (
              <button key={title} aria-pressed={tab === i} onClick={() => setTab(i)}>
                <Icon size={16} />
                {title}
              </button>
            ))}
          </div>
          <div key={tab} className="rate-fields">
            <p>
              {
                [
                  'Set a base fee in Ghana cedis. Leave a service blank for a manual quote.',
                  'Add one route fee to the service fee. It applies in both directions.',
                  'Separate areas with commas. Use each name in one zone only. Unlisted areas get a manual quote.',
                ][tab]
              }
            </p>
            {tab === 2
              ? zones.map((zone) => (
                  <label className="rate-areas" key={zone}>
                    Zone {zone}
                    <textarea
                      rows={3}
                      value={settings[zone]}
                      disabled={busy}
                      onChange={(e) => update(zone, e.target.value)}
                    />
                  </label>
                ))
              : (tab === 0 ? data.services : routes).map((key, index) => (
                  <label className="rate-row" key={key} style={{ '--position': index }}>
                    {tab === 0 ? (
                      <span>{key}</span>
                    ) : (
                      <span>
                        Zone {key[0]} <ArrowRight size={15} /> Zone {key[1]}
                      </span>
                    )}
                    <span className="rate-input">
                      GH₵
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder={tab === 0 ? 'Manual' : 'Required'}
                        maxLength={8}
                        aria-label={
                          tab === 0
                            ? key + ' base fee'
                            : 'Zone ' + key[0] + ' to zone ' + key[1] + ' fee'
                        }
                        value={settings[key]}
                        disabled={busy}
                        onChange={(e) => update(key, e.target.value)}
                      />
                    </span>
                  </label>
                ))}
          </div>
          <label className="rate-mode">
            <input
              type="checkbox"
              checked={settings.sample === 'yes'}
              disabled={busy}
              onChange={(e) => update('sample', e.target.checked ? 'yes' : 'no')}
            />
            <span>
              Label estimates as sample rates
              <small>Clear this only when your prices are ready for customers.</small>
            </span>
          </label>
        </section>
        <section className="rate-preview surface">
          <h3>
            <Calculator size={19} /> Test a fare
          </h3>
          <p>{draft ? 'Previewing unsaved changes' : 'Previewing saved rates'}</p>
          <Choice label="Service" options={data.services} change={choose} value={service} />
          <div className="rate-pair">
            <Choice label="Pickup zone" options={zones} change={setFrom} value={from} />
            <Choice label="Drop-off zone" options={zones} change={setTo} value={to} />
          </div>
          {amount ? (
            <FareCard fare={amount} />
          ) : (
            <p role="alert">Check the selected base fee and route fee.</p>
          )}
          <div className="rate-note">
            <CircleDollarSign size={18} />
            Saving changes affects new requests only. Existing estimates stay the same.
          </div>
        </section>
      </div>
    </section>
  )
}
