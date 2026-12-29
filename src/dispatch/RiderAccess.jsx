import { useState } from 'react'
import { Eye, EyeOff, KeyRound, LockKeyhole, LoaderCircle, ShieldCheck } from 'lucide-react'
import { Dialog } from './Panel.jsx'
import { request } from './api.js'

export function AccessButton({ rider, open }) {
  const login = rider.login
  return (
    <button className="login-access" onClick={open} aria-label={'Login access for ' + rider.name}>
      <KeyRound size={16} /> Login access
      <span className={login?.enabled ? 'enabled' : ''}>
        {!login
          ? 'Set up'
          : !login.enabled
            ? 'Disabled'
            : login.temporary
              ? 'First login pending'
              : 'Enabled'}
      </span>
    </button>
  )
}

function SecretInput({ name, label }) {
  const [shown, toggle] = useState(false)
  return (
    <label>
      {label}
      <span className="secret">
        <input
          required
          type={shown ? 'text' : 'password'}
          autoComplete="new-password"
          name={name}
          minLength={8}
          maxLength={128}
        />
        <button
          type="button"
          className="icon-btn"
          aria-pressed={shown}
          aria-label={'Show ' + label.toLowerCase()}
          onClick={() => toggle(!shown)}
        >
          {shown ? <EyeOff /> : <Eye />}
        </button>
      </span>
    </label>
  )
}

export function AccessDialog({ rider, close, saved }) {
  const login = rider.login
  const [disable, toggle] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      const result = await request('riders/' + rider.id + '/access/', {
        ...values,
        revision: String(login?.revision || 0),
        action: disable ? 'disable' : login ? 'reset' : 'create',
      })
      saved((result.active ? 'Login ready · ' : 'Login disabled · ') + result.username)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog title="Rider login access" close={close} busy={busy}>
      <form onSubmit={submit}>
        <div className="drawer-scroll">
          <div className="person">
            <ShieldCheck />
            <div>
              <strong>{rider.name}</strong>
              <small>{rider.phone}</small>
            </div>
          </div>
          <h3>
            {disable
              ? 'Disable this login?'
              : !login
                ? 'Create a rider login'
                : login.enabled
                  ? 'Reset password'
                  : 'Restore login'}
          </h3>
          {disable ? (
            <p>
              This signs {login.username} out and blocks access to the rider dashboard. The rider
              keeps their assigned deliveries.
            </p>
          ) : (
            <fieldset disabled={busy}>
              {login ? (
                <div>
                  Username · <strong>{login.username}</strong>
                </div>
              ) : (
                <label>
                  Username
                  <input
                    required
                    name="username"
                    autoComplete="off"
                    maxLength={150}
                    placeholder="e.g. kwame.rider"
                  />
                </label>
              )}
              <SecretInput name="new_password1" label="Temporary password" />
              <SecretInput name="new_password2" label="Confirm temporary password" />
              <small>
                Use at least 8 characters. Share the username, temporary password and rider login
                link privately. The rider must choose a new password before opening deliveries.
              </small>
              <a className="text-button" href="/rider/login/" target="_blank" rel="noreferrer">
                Open rider login ↗
              </a>
            </fieldset>
          )}
          {login?.enabled && (
            <button
              type="button"
              disabled={busy}
              className="text-danger access-disable"
              onClick={() => {
                toggle(!disable)
                setError('')
              }}
            >
              {disable ? 'Go back' : 'Disable login'}
            </button>
          )}
        </div>
        <div className="drawer-bottom">
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} className={'primary ' + (disable ? 'danger' : '')} type="submit">
            {busy ? <LoaderCircle className="spin" /> : <LockKeyhole />}
            {disable
              ? 'Confirm disable'
              : !login
                ? 'Create login'
                : login.enabled
                  ? 'Reset password'
                  : 'Restore login'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
