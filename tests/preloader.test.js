import test from 'node:test'
import assert from 'node:assert/strict'
import { startPreloader } from '../src/usePreloader.js'

// Simulate the browser clock and image decoding without network requests.
function setup(t, decode = async () => {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const classes = new Set()
  const intro = Object.assign(new EventTarget(), {
    dataset: { start: String(performance.now()) },
    classList: {
      contains: (name) => classes.has(name),
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
    },
    querySelector: () => ({ decode: async () => {} }),
    removed: false,
    remove() {
      this.removed = true
    },
  })
  globalThis.window = new EventTarget()
  globalThis.document = { getElementById: () => intro, querySelector: () => ({ decode }) }
  globalThis.location = { hash: '' }
  t.after(() => {
    delete globalThis.window
    delete globalThis.document
    delete globalThis.location
  })
  return intro
}

test('a failed photo still releases the page after the opening animation', async (t) => {
  const intro = setup(t, async () => {
    throw new Error('Image unavailable')
  })
  startPreloader(false)
  await new Promise((resolve) => setImmediate(resolve))
  t.mock.timers.tick(500)
  assert.equal(intro.classList.contains('leaving'), false)
  t.mock.timers.tick(900)
  assert.equal(intro.classList.contains('leaving'), true)
  t.mock.timers.tick(350)
  assert.equal(intro.removed, true)
})

test('a stalled photo cannot hold the page indefinitely', (t) => {
  const intro = setup(t, () => new Promise(() => {}))
  startPreloader(false)
  t.mock.timers.tick(2000)
  assert.equal(intro.classList.contains('leaving'), false)
  t.mock.timers.tick(1000)
  assert.equal(intro.classList.contains('leaving'), true)
  t.mock.timers.tick(320)
  assert.equal(intro.removed, true)
})

test('visitors can skip by tapping, even after a Strict Mode remount', (t) => {
  const intro = setup(t)
  const cleanup = startPreloader(false)
  cleanup()
  startPreloader(false)
  intro.dispatchEvent(new Event('click'))
  t.mock.timers.tick(320)
  assert.equal(intro.removed, true)
})

test('Escape dismisses the introduction', (t) => {
  const intro = setup(t)
  startPreloader(false)
  window.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape' }))
  t.mock.timers.tick(320)
  assert.equal(intro.removed, true)
})

test('the reduced motion setting bypasses the animation', (t) => {
  const intro = setup(t)
  startPreloader(true)
  assert.equal(intro.removed, true)
})

test('direct booking links bypass the animation', (t) => {
  const intro = setup(t)
  location.hash = '#delivery'
  startPreloader(false)
  assert.equal(intro.removed, true)
})
