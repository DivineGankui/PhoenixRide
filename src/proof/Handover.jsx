import { Summary } from '../payments/Payment.jsx'
import { money } from '../pricing/Fare.jsx'
import { useState } from 'react'
import {
  Check,
  CheckCircle2,
  LoaderCircle,
  MapPin,
  PackageCheck,
  LockKeyhole,
  UserRound,
  UsersRound,
  Building2,
} from 'lucide-react'
import { Dialog } from '../dispatch/Panel.jsx'
import './proof.css'

const roles = [
  ['recipient', 'Intended recipient', UserRound],
  ['representative', 'Authorised person', UsersRound],
  ['reception', 'Reception or security', Building2],
]

export default function Handover({ order, close, back, submit }) {
  const [collected, collect] = useState('')
  const cash = order.payment?.state === 'cash' ? order.payment.amount : null
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [role, choose] = useState('')
  const [name, setName] = useState('')
  const [confirmed, confirm] = useState(false)
  async function save(e) {
    e.preventDefault()
    if (busy) return
    const recipient = name.trim().replace(/\s+/g, ' ')
    if (!/\p{L}/u.test(recipient)) {
      setError('Enter the name of the person who received the parcel.')
      return
    }
    if (!role || !confirmed) {
      setError('Choose who received the parcel and confirm handover.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await submit({
        recipient,
        received_by: role,
        handover: 'yes',
        ...(cash && { cashCollected: collected }),
      })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <Dialog title="Proof of delivery" close={close} busy={busy}>
      <form onSubmit={save} className="handover">
        <div className="drawer-scroll">
          <div className="pod-parcel">
            <span>
              <PackageCheck size={22} />
            </span>
            <div>
              <strong>{order.type}</strong>
              <small>{order.number}</small>
            </div>
            <p>
              <MapPin size={16} />
              {order.destination}
            </p>
          </div>
          <Summary payment={order.payment} />
          <fieldset disabled={busy}>
            <legend>Who received the parcel?</legend>
            <div className="pod-options">
              {roles.map(([key, label, Icon]) => (
                <label key={key}>
                  <input
                    type="radio"
                    name="received_by"
                    value={key}
                    checked={role === key}
                    required
                    onChange={() => {
                      choose(key)
                      confirm(false)
                    }}
                  />
                  <Icon size={18} />
                  {label}
                  <span>
                    <Check size={14} />
                  </span>
                </label>
              ))}
            </div>
            <label>
              Recipient’s name
              <input
                type="text"
                name="recipient"
                placeholder="Enter their full name"
                value={name}
                maxLength={100}
                required
                autoComplete="off"
                onChange={(e) => {
                  setName(e.target.value)
                  confirm(false)
                }}
              />
            </label>
            {cash && (
              <label className="pod-confirm pm-cash-confirm">
                <input
                  type="checkbox"
                  required
                  checked={collected === cash}
                  onChange={(e) => collect(e.target.checked ? cash : '')}
                />
                <span>
                  I collected <strong>{money(cash)}</strong> in cash.
                </span>
              </label>
            )}
            <label className="pod-confirm">
              <input
                type="checkbox"
                required
                checked={confirmed}
                onChange={(e) => confirm(e.target.checked)}
              />
              <span>
                I confirm the parcel was handed to {name.trim() || 'the person named above'}.
              </span>
            </label>
          </fieldset>
          <small className="pod-private">
            <LockKeyhole size={14} />
            The recipient’s name stays off public tracking. The time is recorded when you save.
          </small>
        </div>
        <div className="drawer-bottom">
          {error && <p role="alert">{error}</p>}
          <p>Saving marks this delivery complete. This step is final.</p>
          <div className="actions">
            <button type="button" className="outline" disabled={busy} onClick={back}>
              Go back
            </button>
            <button type="submit" className="primary" disabled={busy}>
              {busy ? <LoaderCircle className="spin" /> : <CheckCircle2 />}Save proof
            </button>
          </div>
        </div>
      </form>
    </Dialog>
  )
}
