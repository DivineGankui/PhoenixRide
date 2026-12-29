import test from 'node:test'
import assert from 'node:assert/strict'
import { currentSection } from '../src/components/useSectionNavigation.js'

function section(id, top) {
  return { id, getBoundingClientRect: () => ({ top }) }
}

test('manual scrolling follows the visible section instead of an old hash', () => {
  const sections = [section('home', -1800), section('tracking', 84), section('corporate', 610)]
  assert.equal(currentSection(sections, 84, false, '#home'), 'tracking')
})
test('section activation accounts for mobile and desktop header heights', () => {
  const sections = [section('home', -610), section('services', 110)]
  assert.equal(currentSection(sections, 72, false, ''), 'home')
  assert.equal(currentSection(sections, 84, false, ''), 'services')
})
test('the footer wins when the visitor scrolls past the booking form', () => {
  const sections = [section('delivery', -140), section('contact', 530)]
  assert.equal(currentSection(sections, 84, true, '#delivery'), 'contact')
})
test('booking and contact remain distinguishable on tall screens', () => {
  const sections = [section('delivery', 220), section('contact', 945)]
  assert.equal(currentSection(sections, 84, true, '#delivery'), 'delivery')
  assert.equal(currentSection(sections, 84, true, '#contact'), 'contact')
})
