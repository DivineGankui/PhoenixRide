// An illustrated parcel for the booking form. Its label changes at review.
export default function ParcelArt({ reviewing }) {
  return (
    <svg className="parcel-art" viewBox="0 0 440 264" aria-hidden="true">
      <circle fill="#ffe6d3" cx="212" cy="134" r="114" />
      <path
        d="M14 219v-41h23v-16h12v-21h24v42h11v-64h28v43h55v-41h90v64h28v-44h42v-20h28v50h20v-24h30v72z"
        fill="#e0e8f2"
      />
      <path d="M5 220h424" stroke="#cedbe9" strokeWidth="2.5" strokeLinecap="round" />
      <path
        d="M48 191Q6 79 88 70T297 118Q386 145 382 83"
        stroke="#dd5417"
        strokeWidth="3"
        strokeDasharray="4 9"
        strokeLinecap="round"
        fill="none"
        className="parcel-trail"
      />
      <circle cx="48" cy="191" r="7" fill="white" stroke="#243c5c" strokeWidth="5" />
      <g className="parcel-pin">
        <path d="M382 87q-24-27-24-43a24 24 0 0 1 48 0q0 16-24 43" fill="#fa5816" />
        <circle cx="382" cy="43" r="10" fill="white" />
      </g>
      <ellipse cx="208" cy="236" rx="149" ry="12" fill="#223956" opacity=".09" />
      <g className="parcel-box">
        <path fill="#ffb26c" d="M83 85 216 41 335 76 204 125z" />
        <path fill="#fc7629" d="M83 85 204 125V247L83 200z" />
        <path fill="#e45313" d="M204 125 335 76V195L204 247z" />
        <path fill="#ffe2b1" d="M132 69 161 59 282 96 253 107z" />
        <path fill="#ffc775" d="M253 107 282 96V141L275 139 267 147 259 144 253 151Z" />
        <g transform="matrix(1 .35 0 1 103 117)">
          <rect width="75" height="61" fill="white" rx="4" />
          <path stroke="#293954" strokeWidth="4" d="M10 13h31m-31 9h48" />
          <path stroke="#293954" strokeWidth="12" strokeDasharray="2 2 3 4 1 2 5 2" d="M10 44h56" />
        </g>
        <path
          d="M294 167v19m-6-9 6-10 6 5m10-11v19m-6-9 6-10 6 5m-30 29 33-13"
          stroke="#762705"
          strokeWidth="3.5"
          strokeLinecap="round"
          fill="none"
        />
        <g key={reviewing ? 'review' : 'entry'} className="parcel-seal">
          <circle cx="255" cy="195" r="34" fill="#152943" stroke="white" strokeWidth="5" />
          {reviewing ? (
            <path
              d="m241 195 10 10 19-21"
              stroke="white"
              fill="none"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : (
            <path fill="#ff7b33" d="M256 174h15l-13 17h11l-24 25 6-18h-10z" />
          )}
        </g>
      </g>
    </svg>
  )
}
