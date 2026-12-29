import test from 'node:test'
import assert from 'node:assert/strict'
import { keyIndex, slideIndex, swipeStep } from '../src/components/heroControls.js'

test('slides wrap at either end and handle missing photos', () => {
  assert.equal(slideIndex(2, 1, 3), 0)
  assert.equal(slideIndex(0, -1, 3), 2)
  assert.equal(slideIndex(1, 1, 2), 0)
  assert.equal(slideIndex(0, 1, 1), 0)
  assert.equal(slideIndex(0, 1, 0), 0)
})

test('preview keys select a photo and leave tab navigation alone', () => {
  assert.equal(keyIndex('ArrowLeft', 0, 3), 2)
  assert.equal(keyIndex('ArrowRight', 2, 3), 0)
  assert.equal(keyIndex('Home', 1, 3), 0)
  assert.equal(keyIndex('End', 0, 3), 2)
  assert.equal(keyIndex('Tab', 1, 3), null)
})

const touch = (clientX, clientY) => ({ clientX, clientY })
test('horizontal swipes step forward on left and back on right', () => {
  assert.equal(swipeStep(touch(85, 35), touch(20, 55)), 1)
  assert.equal(swipeStep(touch(5, 10), touch(99, 20)), -1)
})

test('scrolling, taps and canceled swipes do not change photos', () => {
  assert.equal(swipeStep(touch(90, 0), touch(40, 120)), 0)
  assert.equal(swipeStep(touch(90, 0), touch(80, 4)), 0)
  assert.equal(swipeStep(null, touch(85, 20)), 0)
})
