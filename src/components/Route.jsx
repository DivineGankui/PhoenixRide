// A schematic route for the example shipment, not a GPS position.
const routePath =
  'M35 75H128Q146 75 157 61L176 36Q182 28 198 28H262Q275 28 284 38L304 58Q312 66 326 66H385'

export default function Route({ active }) {
  return (
    <svg
      className={'route-art' + (active ? ' travelling' : '')}
      viewBox="0 0 420 105"
      aria-hidden="true"
    >
      <g fill="none" stroke="#354456" strokeWidth="1.5">
        <path d="M0 8H50L86 44H208L248 4H420M0 30H39L98 89H248L294 43H420M0 80H62M120 0V105M173 0V105M0 99H315L395 19H420M7 56H36L83 9H150L231 90M255 105V45L300 0M356 105V0M400 105L314 19V0M211 105L310 6M278 0L383 105M189 0L210 21H393" />
      </g>
      <path className="route-base" d={routePath} />
      <path className="route-fill" pathLength="100" d={routePath} />
      <circle cx="35" cy="75" r="7" fill="#ff762e" stroke="white" strokeWidth="3" />
      <g transform="translate(385 66)">
        <path d="M0 0Q-16 -16 -16 -26A16 16 0 1 1 16 -26Q16 -16 0 0" fill="#ff7936" />
        <circle cy="-26" r="6" fill="#142030" />
      </g>
      {active && (
        <g transform="translate(262 28)">
          <circle className="beacon" r="13" fill="#ff762e" opacity=".4" />
          <circle className="checkpoint" r="7" fill="white" stroke="#ff762e" strokeWidth="4" />
        </g>
      )}
    </svg>
  )
}
