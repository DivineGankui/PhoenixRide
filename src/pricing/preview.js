// Draft preview only. Django validates the published settings and prices bookings.
export const zones = ['A', 'B', 'C']
export const routes = ['AA', 'AB', 'AC', 'BB', 'BC', 'CC']

function pesewas(input) {
  if (!/^\d{1,5}(?:\.\d{1,2})?$/.test(input.trim())) return null
  const [whole, fraction = ''] = input.trim().split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}

export function preview(rates, service, fromZone, toZone) {
  const route = rates[[fromZone, toZone].sort().join('')]
  const base = rates[service]
  if (!base.trim()) return { manual: 'service' }
  const a = pesewas(base)
  const b = pesewas(route)
  if (!a || b === null) return null
  const area = (zone, index = 0) =>
    rates[zone]
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean)[index] || 'Zone ' + zone
  return {
    base,
    route,
    fromZone,
    toZone,
    sample: rates.sample === 'yes',
    origin: area(fromZone),
    destination: area(toZone, fromZone === toZone ? 1 : 0),
    total: ((a + b) / 100).toFixed(2),
  }
}
