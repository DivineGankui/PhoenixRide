import { CircleDot, MapPin, Package } from 'lucide-react'

// Keep the live preview limited to the service and addresses.
export default function RouteSummary({ data, swapped }) {
  const { pickup, destination, type } = data
  return (
    <div className="route-summary">
      <div className="summary-service">
        <Package size={19} aria-hidden="true" />
        <strong key={type}>{type || 'Your delivery route'}</strong>
      </div>
      <dl key={swapped}>
        {[
          [CircleDot, 'Pickup', pickup.trim()],
          [MapPin, 'Drop-off', destination.trim()],
        ].map(([Icon, label, address]) => (
          <div key={label} data-ready={Boolean(address)}>
            <dt>
              <Icon size={17} aria-hidden="true" />
              {label}
            </dt>
            <dd title={address}>{address || 'Add location'}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
