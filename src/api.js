// Ask Django for a fresh CSRF token even after admin login rotates the cookie.
export async function post(endpoint, data, signal) {
  const offline = 'Cannot reach PhoenixRide. Check your connection and try again.'
  let response
  let result
  try {
    const request = AbortSignal.timeout(15000)
    const options = { signal: signal ? AbortSignal.any([request, signal]) : request }
    const token = await fetch('/api/csrf/', options)
    if (!token.ok) throw new Error()
    const { token: csrf } = await token.json()
    response = await fetch('/api/' + endpoint + '/', {
      ...options,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf },
      body: JSON.stringify(data),
    })
    result = await response.json()
  } catch {
    throw new Error(offline)
  }
  if (!response.ok) {
    const error = new Error(result.error || offline)
    error.status = response.status
    error.fields = result.fields
    error.fareChanged = result.fareChanged
    throw error
  }
  if (endpoint === 'fare') {
    if (typeof result?.fare?.version !== 'string') throw new Error(offline)
    return result
  }
  if (!result?.number || (endpoint === 'track' && !Array.isArray(result.steps))) {
    throw new Error(offline)
  }
  return result
}
