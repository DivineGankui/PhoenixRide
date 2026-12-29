export const actions = {
  received: 'Confirm delivery',
  confirmed: 'Mark as picked up',
  picked_up: 'Start delivery',
  in_transit: 'Mark as delivered',
}

export function visibleJobs(rows, filter, q) {
  const key = q.trim().toLowerCase().replace(/[\s-]/g, '')
  return rows.filter(
    (row) =>
      (!filter || row.status === filter) &&
      [row.number, row.name, row.pickup, row.destination, row.type].some((value) =>
        value?.toLowerCase().replace(/[\s-]/g, '').includes(key),
      ),
  )
}

export function progressBody(order, stages) {
  const index = stages.indexOf(order.status)
  if (index < 0 || !stages[index + 1]) throw Error('This delivery is closed.')
  return {
    expected: order.status,
    status: stages[index + 1],
    version: String(order.assignment_version),
  }
}

// A changed job must be reviewed afresh, even if it returns to the same rider.
export function openJob(rows, panel) {
  if (!panel) return null
  return (
    rows.find(
      (row) =>
        row.id === panel.id &&
        row.status === panel.status &&
        row.assignment_version === panel.version,
    ) || null
  )
}
