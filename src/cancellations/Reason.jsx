export const reasons = [
  'Plans changed',
  'Incorrect pickup or drop-off',
  'Duplicate booking',
  'Delivery timing',
  'Payment issue',
  'Other',
]

export default function Reason({ value, change, disabled, staff = false }) {
  return (
    <label className="cx-reason">
      Cancellation reason
      <select disabled={disabled} value={value} onChange={(e) => change(e.target.value)} required>
        <option value="">Select a reason</option>
        {(staff
          ? ['Customer request', 'Rider unavailable', 'Service unavailable', ...reasons]
          : reasons
        ).map((reason) => (
          <option key={reason}>{reason}</option>
        ))}
      </select>
    </label>
  )
}
