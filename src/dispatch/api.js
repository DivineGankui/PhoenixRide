// Use the same session as Django admin. Search terms stay out of URLs.
export async function request(path, body, signal) {
  const options = { signal: signal || AbortSignal.timeout(20000), cache: 'no-store' }
  if (body) {
    const csrf = await fetch('/dashboard/csrf/', options)
    if (!csrf.ok) throw new Error('Unable to connect. Try again.')
    const { token } = await csrf.json()
    options.method = 'POST'
    options.headers = { 'X-CSRFToken': token, 'Content-Type': 'application/json' }
    if (path !== 'logout/') options.body = JSON.stringify(body)
  }
  const response = await fetch('/dashboard/' + path, options)
  if (response.status === 401 || response.status === 403 || path === 'logout/') {
    window.location.replace('/dashboard/login/')
    throw new Error('Please sign in again.')
  }
  const result = await response.json().catch(() => null)
  if (!result || !response.ok) {
    const problem = new Error(result?.error || 'Could not reach dispatch. Please try again.')
    problem.fields = result?.fields
    problem.fareChanged = result?.fareChanged
    problem.delivery = result?.delivery
    throw problem
  }
  return result
}

export const displayTime = (
  value,
  options = { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' },
) => new Date(value).toLocaleString('en-GB', { timeZone: 'Africa/Accra', ...options })

export const initials = (name) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join('')
    .toUpperCase()
export const total = (counts) => Object.values(counts).reduce((a, b) => a + b, 0)

export function valueFor(counts, status) {
  if (status === 'active')
    return ['confirmed', 'picked_up', 'in_transit'].reduce((v, s) => v + (counts[s] || 0), 0)
  return status ? counts[status] || 0 : total(counts)
}
