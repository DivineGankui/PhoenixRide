// Shared shapes for the six illustrated service links.
function Wheel({ x, y, r = 15 }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill="#142338" />
      <circle r={r * 0.55} fill="#bcccdc" />
      <circle r={r * 0.25} fill="#394c68" />
    </g>
  )
}

function Parcel({ x, y, size }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size / 50})`}>
      <path fill="#ff8d3c" d="M0 5h50v41H0z" />
      <path fill="#eb5113" d="M34 5h16v41H34z" />
      <path fill="#ffc786" d="M0 5 8 0h38l4 5z" />
      <path fill="#fff1d6" d="M13 5l5-5h8l-5 5v12l-4-2-4 2z" />
      <path fill="#622809" d="M5 37h11v3H5z" />
    </g>
  )
}

function Scooter() {
  return (
    <>
      <Wheel x={108} y={106} r={18} />
      <Wheel x={216} y={106} r={18} />
      <path
        fill="none"
        stroke="#1c304c"
        strokeWidth="7"
        strokeLinecap="round"
        d="M216 106l-16-53-7-14h-17"
      />
      <path
        fill="#ff6a20"
        d="M77 101q2-32 32-32h43l-3 29h19q11-3 14-16l6-36h12l12 38q-19 2-21 24h-39l-12-7z"
      />
      <path fill="#bc350b" d="M77 101h63l-8-8H79zm103 4 8-12q6-10 24-9l-4-11q-15 3-21 14z" />
      <path fill="#203651" d="M85 102a23 23 0 0 1 46 0zM142 103h47v6h-37z" />
      <rect x="107" y="62" width="53" height="12" rx="6" fill="#142338" />
      <rect x="69" y="24" width="59" height="44" rx="6" fill="#ff621e" />
      <rect x="69" y="24" width="19" height="44" rx="5" fill="#cf3e0d" />
      <path d="M70 36h58" stroke="#142338" strokeWidth="3" />
      <path fill="#fff" d="M107 42h10l-7 7h6l-13 12 3-9h-6z" />
      <path d="M92 85h16m54 14h10" stroke="#fff6d8" strokeWidth="4" strokeLinecap="round" />
      <path fill="#ff621e" d="M190 46q1-12 21-11v18h-18zM194 92q21-27 47 2l-3 3q-17-13-43 0z" />
      <path d="M209 37q9 0 6 14h-6z" fill="white" stroke="#293e57" strokeWidth="2" />
      <path d="M187 39l-6-13" stroke="#22374e" strokeWidth="3" />
      <ellipse cx="178" cy="24" rx="7" ry="5" fill="#23374e" />
    </>
  )
}

function Express() {
  return (
    <>
      <rect x="142" y="14" width="14" height="23" fill="#273d57" />
      <rect x="134" y="11" width="30" height="9" rx="4" fill="#ff681c" />
      <path stroke="#273d57" strokeWidth="9" d="M182 42l12-13" />
      <circle cx="146" cy="75" r="49" fill="#172941" />
      <circle cx="151" cy="75" r="49" fill="#ff641a" />
      <circle cx="151" cy="75" r="40" fill="#fff" />
      <path stroke="#62758b" strokeWidth="3.8" d="M151 40v6m0 58v6m29-35h6m-70 0h6" />
      <path d="M151 75l-19-10" stroke="#1d3047" strokeWidth="6" strokeLinecap="round" />
      <path
        className="clock-hand"
        d="M151 75l12-24"
        stroke="#ff5819"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <circle cx="151" cy="75" r="5" fill="#1d3047" />
      <Parcel x={182} y={78} size={50} />
    </>
  )
}

function Van() {
  return (
    <>
      <rect x="65" y="41" width="115" height="68" rx="5" fill="#ff661e" />
      <path fill="#d8410b" d="M65 45q0-4 5-4h16v65H65z" />
      <path fill="#1e3450" d="M60 100h123V58h30q6 0 11 8l17 23v22H60z" />
      <path fill="#b8d9ee" d="M191 66h23l16 21h-39z" />
      <path fill="#fff" d="M212 66h-7l-11 21h7zM130 56h18l-14 15h12l-26 22 7-17h-12z" />
      <path stroke="#ffbb71" strokeWidth="6" d="M232 98h10" />
      <path stroke="#ffede1" strokeWidth="3" d="M193 94h8" />
      <Wheel x={105} y={108} r={16} />
      <Wheel x={209} y={108} r={16} />
    </>
  )
}

function Flight() {
  return (
    <>
      <g fill="#fff">
        <rect x="47" y="60" width="60" height="15" rx="8" />
        <circle cx="73" cy="59" r="14" />
        <rect x="193" y="87" width="62" height="14" rx="7" />
        <circle cx="229" cy="84" r="15" />
      </g>
      <g transform="rotate(-18 150 72)">
        <path fill="#213852" d="M143 67 95 22h25l61 45z" />
        <path fill="#ff621e" d="m67 64-11-36h16l25 36z" />
        <path fill="#fff" d="M55 58h140q24-1 44 17 8 11-20 11H106q-32-4-51-28" />
        <path fill="#2c4059" d="M65 70h172q17 16-18 16H106Q80 82 65 70" />
        <path
          stroke="#233952"
          strokeDasharray="1 10"
          strokeLinecap="round"
          strokeWidth="4"
          d="M107 64h77"
        />
        <path fill="#1d3047" d="M202 59h6l14 5h-20z" />
        <path fill="#ff621e" d="M139 73h45l-77 44H84zM79 72H46l-7-6h40z" />
        <rect x="148" y="88" width="27" height="12" rx="5" fill="#283952" />
      </g>
    </>
  )
}

function Office() {
  return (
    <>
      <path fill="#1c304a" d="M92 124V30l53-15 23 9v100z" />
      <path fill="#39516e" d="M92 124V30l53-15v109z" />
      <path fill="#ff6b20" d="M150 124V50l44-10 19 7v77z" />
      <path fill="#c53d0a" d="M194 40l19 7v77h-19z" />
      {[0, 1, 2, 3].map((i) => (
        <path key={i} d={`M102 ${42 + 17 * i}v8m15 -8v8m15-8v8`} stroke="#c9e4ef" strokeWidth="6" />
      ))}
      {[0, 1, 2].map((i) => (
        <path key={i} d={`M159 ${62 + 15 * i}h26`} stroke="#fff4df" strokeWidth="5" />
      ))}
      <path fill="#16273a" d="M113 124v-20h15v20m34 0v-20h20v20z" />
      <Parcel x={68} y={91} size={36} />
      <Parcel x={204} y={98} size={28} />
    </>
  )
}

function Shop() {
  return (
    <>
      <path fill="#ff6821" d="M83 49h97l10 75H75z" />
      <path fill="#d8410b" d="m83 49 15 75H75z" />
      <path
        fill="none"
        stroke="#1f354e"
        strokeWidth="6"
        strokeLinecap="round"
        d="M110 61V41a21 21 0 0 1 42 0v20"
      />
      <path fill="#fff8e9" d="M132 69h15l-11 13h10l-23 21 6-15h-11z" />
      <path d="M176 80h44l-6 44h-32z" fill="#1c314b" />
      <path d="M177 92h43l-3 20h-37z" fill="#fff" />
      <path stroke="#ff6620" strokeWidth="5" fill="none" d="M201 70l8-33 13-5" />
      <path fill="#364f6e" d="M170 73h55v10h-55zm6-8h43v8h-43z" />
    </>
  )
}

const pictures = {
  scooter: Scooter,
  express: Express,
  van: Van,
  flight: Flight,
  office: Office,
  shop: Shop,
}

export default function ServiceArt({ scene }) {
  const Picture = pictures[scene]
  return (
    <svg aria-hidden="true" className={'service-art ' + scene} viewBox="0 0 300 146">
      <circle cx="156" cy="82" r="65" fill="var(--sun)" />
      <g className="scenery" fill="var(--distant)">
        <path d="M20 123V97h16V82h22v25h20V90h18v34zm164 0V97h21V77h17V65h21v40h11V91h15v32z" />
        <path d="M7 124h286" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </g>
      <ellipse cx="150" cy="126" rx="94" ry="4" fill="#20314b" opacity=".10" />
      <g className="streaks" fill="none" stroke="#ff762c" strokeWidth="3" strokeLinecap="round">
        <path d="M22 53h26M38 64h14M246 36h19" />
      </g>
      <g className="subject">
        <Picture />
      </g>
    </svg>
  )
}
