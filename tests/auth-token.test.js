import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const code = readFileSync(
  new URL('../backend/deliveries/static/deliveries/auth-token.js', import.meta.url),
  'utf8',
)

function fixture(fetch, action = 'https://phoenix.test/customer/login/') {
  const field = { value: 'old' }
  const alert = {}
  const submissions = []
  const form = {
    method: 'post',
    action,
    isConnected: true,
    elements: { namedItem: () => field },
    addEventListener(name, fn) {
      this[name] = fn
    },
    setAttribute() {},
    removeAttribute() {},
    after() {},
    requestSubmit(submitter) {
      this.fire(submitter)
    },
    fire(submitter) {
      const event = {
        submitter,
        preventDefault() {
          this.defaultPrevented = true
        },
      }
      const done = this.submit(event)
      if (!event.defaultPrevented) submissions.push([field.value, submitter])
      return done
    },
  }
  const document = {
    currentScript: { dataset: { tokenUrl: '/api/csrf/' } },
    querySelector: () => form,
    createElement: () => Object.assign(alert, { setAttribute() {} }),
  }
  runInNewContext(code, {
    document,
    fetch,
    location: new URL('https://phoenix.test/'),
    URL,
    AbortController,
    setTimeout,
    clearTimeout,
  })
  return { form, alert, submissions }
}

test('refresh before every sign-in, keep the submitter and ignore double clicks', async () => {
  let calls = 0
  const { form, submissions } = fixture(async (url, options) => {
    assert.equal(url, '/api/csrf/')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.mode, 'same-origin')
    assert.equal(options.credentials, 'same-origin')
    return { ok: true, json: async () => ({ token: 'fresh' + ++calls }) }
  })
  const button = {}
  await Promise.all([form.fire(button), form.fire(button)])
  assert.deepEqual(submissions, [['fresh1', button]])
  await form.fire()
  assert.deepEqual(submissions[1], ['fresh2', undefined])
})

test('failed refresh leaves the form available for retry without posting', async () => {
  let online = false
  const { form, alert, submissions } = fixture(async () => ({
    ok: online,
    json: async () => ({ token: 'new' }),
  }))
  await form.fire()
  assert.equal(submissions.length, 0)
  assert.equal(alert.hidden, false)
  online = true
  await form.fire()
  assert.equal(submissions.length, 1)
  assert.equal(alert.hidden, true)
})

test('leave external forms alone', () => {
  assert.equal(fixture(null, 'https://example.invalid/').form.submit, undefined)
})
