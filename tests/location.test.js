import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canShare, distance, getFix, positionFields } from '../src/live/position.js'

test('only active delivery stages allow sharing', () => {
  for (const status of ['received', 'confirmed', 'cancelled', 'delivered', 'unknown']) {
    assert.equal(canShare({ status }), false)
  }
  for (const status of ['picked_up', 'in_transit']) assert.equal(canShare({ status }), true)
})

test('fresh finite GPS readings are sent as strings with age and accuracy', () => {
  const coords = { latitude: 5.6, longitude: -0.19, accuracy: 12.1 }
  const position = { coords, timestamp: 20000 }
  assert.deepEqual(positionFields(position, 22200), {
    lat: '5.6',
    lng: '-0.19',
    accuracy: '12.1',
    age: '2.2',
  })
  assert.throws(() => positionFields(position, 40000))
  assert.throws(() => positionFields({ ...position, coords: { ...coords, latitude: NaN } }, 22000))
  assert.equal(distance(coords.accuracy), '13 m')
  assert.equal(distance(1200), '1.2 km')
})

test('request fresh device location and explain permission denial', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  try {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        geolocation: {
          getCurrentPosition(ok, fail, options) {
            assert.equal(options.maximumAge, 0)
            assert.equal(options.enableHighAccuracy, true)
            fail({ code: 1 })
          },
        },
      },
    })
    await assert.rejects(getFix(), /Allow location/)
  } finally {
    if (original) Object.defineProperty(globalThis, 'navigator', original)
    else delete globalThis.navigator
  }
})
