// Sign-in forms can outlive their CSRF token when a different tab logs in.
// Only renew before an explicit sign-in or registration. Never replay a POST.
;(() => {
  const endpoint = document.currentScript.dataset.tokenUrl
  const form = document.querySelector('form[data-auth-form], form#login-form')
  const field = form?.elements.namedItem('csrfmiddlewaretoken')
  if (!field || form.method !== 'post' || new URL(form.action).origin !== location.origin) return

  let pending = false
  let ready = false
  const message = document.createElement('p')
  message.setAttribute('role', 'alert')
  message.hidden = true
  form.after(message)

  form.addEventListener('submit', async (event) => {
    if (ready || event.defaultPrevented) return
    event.preventDefault()
    if (pending) return
    pending = true
    message.hidden = true
    form.setAttribute('aria-busy', 'true')
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10000)
    try {
      const response = await fetch(endpoint, {
        cache: 'no-store',
        credentials: 'same-origin',
        mode: 'same-origin',
        redirect: 'error',
        signal: controller.signal,
      })
      if (!response.ok) throw new Error()
      const { token } = await response.json()
      if (typeof token !== 'string' || !token) throw new Error()
      if (!form.isConnected || new URL(form.action).origin !== location.origin) return
      field.value = token
      ready = true
      form.requestSubmit(event.submitter || undefined)
    } catch {
      message.textContent = 'Could not refresh this form. Check your connection and try again.'
      message.hidden = false
    } finally {
      clearTimeout(timeout)
      ready = false
      pending = false
      form.removeAttribute('aria-busy')
    }
  })
})()
