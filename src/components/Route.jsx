import { useLayoutEffect, useRef } from 'react'
import { Motorbike } from 'lucide-react'

// This street illustration shows milestones only. It never represents GPS coordinates.
const journey = 'M71 173H147Q156 173 162 164L194 119Q200 111 211 111H282Q291 111 298 104L336 66'
const remaining = 'H381Q391 66 398 76L416 97Q421 103 432 103H475'
const roads =
  'M-16 173H147Q156 173 162 164L194 119Q200 111 211 111H282Q291 111 298 104L366 36H574M336 66H381Q391 66 398 76L416 97Q421 103 432 103H575M119 -15V43L207 111V255M-6 84H94L149 40V-10M364 -15V68M475 -10V158L576 229M234 266L342 158H584M71 265V84M-10 215H247L347 270'
const blocks = [
  [9, 10],
  [154, 4],
  [9, 94],
  [89, 94],
  [218, 121],
  [365, 168],
  [6, 182],
  [246, 8],
  [484, 44],
  [490, 109],
  [393, 42],
  [85, 182],
]

export default function Route({ step, reduced }) {
  const active = step != null
  const path = useRef(null)
  const rider = useRef(null)

  // The outline and marker use one distance along the very same SVG curve.
  useLayoutEffect(() => {
    if (!active) return
    const line = path.current
    const marker = rider.current
    const length = line.getTotalLength()
    const target = [0, 0.13, 0.33, 0.69, 1][step]
    let frame
    const draw = (progress) => {
      const { x, y } = line.getPointAtLength(length * progress * target)
      marker.setAttribute('transform', 'translate(' + x + ' ' + y + ')')
      line.style.strokeDashoffset = String(100 * (1 - progress * target))
    }
    if (reduced || !target) {
      draw(1)
      return
    }

    const start = performance.now()
    function tick(time) {
      const t = Math.max(0, Math.min(1, (time - start) / (700 + 1400 * target)))
      draw(t * t * (3 - 2 * t))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    draw(0)
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [active, reduced, step])

  return (
    <svg className="route-art" viewBox="0 0 550 244" aria-hidden="true">
      <rect width="550" height="244" fill="#e6ebf0" />
      <g fill="#c0dfd0">
        <path d="M0 0h94v44L72 83H0zM341 161h93v60h-45l-42 23h-91zM486 2h70v70h-42z" />
        <circle cx="240" cy="59" r="34" />
      </g>
      <path
        d="M300-10Q347 45 278 87T343 193Q380 208 357 264"
        stroke="#b4d8ec"
        strokeWidth="21"
        fill="none"
      />
      <g stroke="white" strokeWidth="4" fill="none">
        <path d="M0 51H117L201 7H400M0 126H99L205 40H324L450 194H563M40 0V245M100 39V95L183 172H328M122 112V244M6 144H128L202 216M239 -5V225M0 18H248M434 0V250M516 0V249M410 0V252M375 121H557M262 111V221M390 70L467 0M153 244L344 53M362 54V246M76 196H247M352 193H531M272 0V54L314 97M141 0L257 90M449 21L534 86" />
      </g>
      <g fill="#d5dee6">
        {blocks.map(([x, y]) => (
          <path
            key={x + '-' + y}
            transform={`translate(${x} ${y})`}
            d="M0 0h21v10H0zm0 14h21v9H0zm25-14h14v23H25z"
          />
        ))}
      </g>
      <path d={roads} fill="none" stroke="#fff" strokeWidth="12" strokeLinejoin="round" />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={journey + remaining} stroke="#758798" strokeWidth="4.5" strokeDasharray="2 9" />
        {active && (
          <path
            ref={path}
            className="route-progress"
            pathLength="100"
            d={journey + remaining}
            stroke="#ed500d"
            strokeWidth="6"
          />
        )}
      </g>
      <circle cx="71" cy="173" r="10" fill="white" stroke="#172941" strokeWidth="6" />
      <path
        d="M475 103S454 80 454 68a21 21 0 0 1 42 0q0 12-21 35Z"
        fill="#f65715"
        stroke="white"
        strokeWidth="3"
      />
      <circle cx="475" cy="68" r="7" fill="white" />
      <g className="place-label" textAnchor="middle">
        <text x="71" y="221">
          Pickup
        </text>
        <text x="466" y="154">
          Drop-off
        </text>
      </g>
      {active && (
        <g ref={rider} transform="translate(336 66)">
          <g className="rider-pin">
            <circle className="rider-wave" r="38" fill="#ff621e" opacity=".25" />
            <circle r="25" fill="#142237" stroke="white" strokeWidth="4" />
            <Motorbike x="-15" y="-15" width="30" height="30" color="white" />
          </g>
        </g>
      )}
    </svg>
  )
}
