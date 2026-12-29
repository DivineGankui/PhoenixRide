export function duty(rider) {
  return !rider.onDuty ? 'off' : rider.active ? 'busy' : 'free'
}

export function matchesRider(rider, term, vehicles) {
  const clean = (s) => s.toLowerCase().replace(/[\s()+-]/g, '')
  const q = clean(term)
  return [
    rider.name,
    rider.phone,
    rider.phone.replace(/^\+233/, '0'),
    rider.area,
    rider.plate,
    vehicles[rider.vehicle],
  ].some((s) => clean(s).includes(q))
}

export function assignmentBody(order, rider) {
  return {
    expected: order.status,
    version: String(order.assignmentVersion ?? order.assignment_version),
    rider: rider ? String(rider.id) : '',
    revision: rider ? String(rider.revision) : '',
  }
}
