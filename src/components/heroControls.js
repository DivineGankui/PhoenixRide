// Wrap in either direction, including after a failed photo is removed.
export function slideIndex(index, step, count) {
  return count ? (index + step + count) % count : 0
}

export function swipeStep(start, end) {
  if (!start || !end) return 0
  const x = start.clientX - end.clientX
  const y = start.clientY - end.clientY
  if (Math.abs(x) < 45 || Math.abs(x) < Math.abs(y) * 1.5) return 0
  return Math.sign(x)
}

export function keyIndex(key, index, count) {
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  if (key === 'ArrowLeft') return slideIndex(index, -1, count)
  if (key === 'ArrowRight') return slideIndex(index, 1, count)
  return null
}
