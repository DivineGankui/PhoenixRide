import { useEffect, useState } from 'react'
import { Boxes, Clock3, Truck, PackageCheck } from 'lucide-react'
import { displayTime, total, valueFor } from './api.js'

function AnimatedCount({ value, reduced }) {
  const [shown, setShown] = useState(reduced ? value : 0)
  useEffect(() => {
    if (reduced || !value) {
      setShown(value)
      return
    }
    let frame
    const start = performance.now()
    function draw(time) {
      const t = Math.max(0, Math.min((time - start) / 550, 1))
      setShown(Math.round(value * (1 - (1 - t) ** 3)))
      if (t < 1) frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [value, reduced])
  return <strong>{shown.toLocaleString()}</strong>
}

function Trend({ values, id }) {
  const peak = Math.max(1, ...values)
  const points = values.map((value, i) => [i * 16, 31 - (28 * value) / peak])
  const curve = points
    .slice(1)
    .reduce(
      (d, [x, y], i) =>
        d + ' C' + (x - 8) + ' ' + points[i][1] + ' ' + (x - 8) + ' ' + y + ' ' + x + ' ' + y,
      'M' + points[0].join(' '),
    )
  return (
    <svg viewBox="-2 -1 102 39" className="trend" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".22" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={curve + ' V38 H0Z'} fill={'url(#' + id + ')'} />
      <path
        d={curve}
        pathLength="1"
        className="trace"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  )
}

const metrics = [
  ['', 'Total deliveries', Boxes, 'orange'],
  ['received', 'New requests', Clock3, 'amber'],
  ['active', 'In progress', Truck, 'blue'],
  ['delivered', 'Delivered', PackageCheck, 'green'],
]

export function Metrics({ data, openList, reduced }) {
  return (
    <section className="metrics" aria-label="All-time totals">
      {metrics.map(([key, label, Icon, color], index) => {
        const values = data.series.map((day) => valueFor(day.counts, key))
        return (
          <button
            key={label}
            className={'surface metric ' + color}
            onClick={() => openList(key)}
            style={{ '--delay': index * 65 + 'ms' }}
            title={
              'All-time total. Bookings by creation date over the last 7 days: ' + values.join(', ')
            }
          >
            <span className="metric-label">
              <span className="metric-icon">
                <Icon size={19} />
              </span>
              {label}
            </span>
            <div className="metric-value">
              <AnimatedCount value={valueFor(data.counts, key)} reduced={reduced} />
              <Trend values={values} id={'trend' + index} />
            </div>
          </button>
        )
      })}
    </section>
  )
}

export function Reports({ data, openList, period }) {
  const { series, periodCounts, labels, services, byService } = data
  const count = total(periodCounts)
  const max = Math.max(1, ...series.map((d) => total(d.counts)))
  const [hover, setHover] = useState(null)
  const selected = series[hover]
  return (
    <div className="reports">
      <section className="surface volume">
        <h2>Booking volume</h2>
        <div className="chart-heading">
          <b>{count.toLocaleString()}</b> requests in{' '}
          {period === '1' ? 'the current day' : 'the last ' + period + ' days'}
        </div>
        <div className="columns" onMouseLeave={() => setHover(null)} onBlur={() => setHover(null)}>
          {series.map((day, i) => {
            const n = total(day.counts)
            const date = displayTime(day.date, { month: 'short', day: 'numeric' })
            return (
              <button
                key={day.date}
                className="column"
                aria-label={date + ', ' + n + ' deliveries'}
                onFocus={() => setHover(i)}
                onMouseEnter={() => setHover(i)}
                onClick={() => setHover(i)}
              >
                <i style={{ height: (n / max) * 100 + '%', '--delay': i * 18 + 'ms' }} />
                {(series.length <= 7 || i % 5 === 0) && (
                  <small>
                    {series.length <= 7 ? displayTime(day.date, { weekday: 'short' }) : date}
                  </small>
                )}
              </button>
            )
          })}
        </div>
        <p>
          {selected
            ? displayTime(selected.date, { month: 'long', day: 'numeric' }) +
              ' · ' +
              total(selected.counts) +
              ' requests'
            : 'Daily requests by booking date in Accra'}
        </p>
      </section>
      <section className="surface breakdown">
        <h2>Delivery status</h2>
        <p>Current stage of bookings in this period</p>
        {Object.entries(labels).map(([status, label]) => (
          <button className={'legend ' + status} key={status} onClick={() => openList(status)}>
            <i />
            {label}
            <b>{periodCounts[status] || 0}</b>
          </button>
        ))}
      </section>
      <section className="surface service-report">
        <h2>Bookings by service</h2>
        {services.map((service) => (
          <button key={service} onClick={() => openList('', service)}>
            {service}
            <span>
              <i style={{ width: ((byService[service] || 0) / Math.max(1, count)) * 100 + '%' }} />
            </span>
            <b>{byService[service] || 0}</b>
          </button>
        ))}
      </section>
    </div>
  )
}
