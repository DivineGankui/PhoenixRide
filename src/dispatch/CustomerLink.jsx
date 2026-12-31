import { useState } from 'react'
import { UserRoundCheck } from 'lucide-react'
import { request } from './api.js'

export default function CustomerLink({ order, updated }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const body = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      updated(await request('delivery/' + order.id + '/customer/', body))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  if (order.hasCustomer)
    return (
      <div className="pm-tip" role="status">
        <UserRoundCheck size={16} />
        Saved to customer account
      </div>
    )
  return (
    <details className="pm-box">
      <summary style={{ cursor: 'pointer', fontWeight: 650 }}>Link a customer account</summary>
      <form className="pm-form" onSubmit={submit}>
        <p>
          Call the original booking number to verify ownership. Ask for the code under My account.
          Linking gives access to this delivery and its payment history.
        </p>
        <label>
          Customer code
          <input
            name="code"
            required
            maxLength={14}
            autoComplete="off"
            placeholder="C-XXXXXXXXXXXX"
          />
        </label>
        <label>
          <input
            type="checkbox"
            required
            name="verified"
            value="yes"
            style={{ display: 'inline', width: 'auto' }}
          />{' '}
          I verified this customer and the delivery.
        </label>
        {error && <div role="alert">{error}</div>}
        <button disabled={busy} className="primary">
          {busy ? 'Linking…' : 'Link delivery'}
        </button>
      </form>
    </details>
  )
}
