import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { LocateFixed, Minus, Motorbike, Plus, RefreshCw } from 'lucide-react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

export default function RiderMap({ point, reduced }) {
  const container = useRef(null)
  const layers = useRef(null)
  const [pin, setPin] = useState(null)
  const [fault, setFault] = useState(false)
  const [follow, setFollow] = useState(true)
  const position = [point.lat, point.lng]

  useEffect(() => {
    const map = L.map(container.current, {
      zoomControl: false,
      scrollWheelZoom: false,
      minZoom: 3,
      maxZoom: 19,
      zoomAnimation: !reduced,
      fadeAnimation: !reduced,
      inertia: !reduced,
    }).setView(
      position,
      Math.max(7, Math.min(16, Math.floor(Math.log2(12000000 / point.accuracy)))),
    )
    map.attributionControl.setPrefix(false)
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      referrerPolicy: 'strict-origin-when-cross-origin',
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>',
    }).addTo(map)
    function checkTiles() {
      const loaded = tiles.getContainer().querySelector('img.leaflet-tile-loaded')
      setFault(!loaded)
    }
    tiles.on('load', checkTiles)
    map.on('dragstart keydown', () => setFollow(false))
    const accuracy = L.circle(position, {
      radius: point.accuracy,
      color: '#cb460d',
      weight: 1,
      opacity: 0.5,
      fillOpacity: 0.09,
      interactive: false,
    }).addTo(map)
    const marker = L.marker(position, {
      icon: L.divIcon({ className: 'gps-marker', iconSize: [46, 46] }),
      interactive: false,
      keyboard: false,
    }).addTo(map)
    setPin(marker.getElement())
    layers.current = { map, marker, accuracy, tiles }
    const observer = new ResizeObserver(() => map.invalidateSize({ animate: false }))
    observer.observe(container.current)
    return () => {
      observer.disconnect()
      tiles.off('load', checkTiles)
      map.remove()
      layers.current = null
    }
  }, [reduced])

  // Ease between actual reported positions only. Never project a planned route.
  useEffect(() => {
    const { map, marker, accuracy } = layers.current
    const from = marker.getLatLng()
    const to = L.latLng(point.lat, point.lng)
    const metres = from.distanceTo(to)
    const animate = !reduced && metres > 1 && metres < 1500
    if (follow && !map.getBounds().pad(-0.22).contains(to)) {
      map.panTo(to, { animate, duration: 0.8 })
    }
    accuracy.setRadius(point.accuracy)
    const start = performance.now()
    let frame
    function move(now) {
      const t = animate ? Math.min(1, (now - start) / 850) : 1
      const fraction = t * t * (3 - 2 * t)
      const p = [
        from.lat + (to.lat - from.lat) * fraction,
        from.lng + (to.lng - from.lng) * fraction,
      ]
      marker.setLatLng(p)
      accuracy.setLatLng(p)
      if (t < 1) frame = requestAnimationFrame(move)
    }
    move(start)
    return () => cancelAnimationFrame(frame)
  }, [point, follow, reduced])

  function centre() {
    setFollow(true)
    layers.current.map.panTo(position, { animate: !reduced, duration: 0.5 })
  }

  return (
    <div className="gps-stage">
      <div ref={container} className="gps-map" role="region" aria-label="Rider location map" />
      {pin &&
        createPortal(
          <span className="gps-bike">
            <Motorbike size={24} />
          </span>,
          pin,
        )}
      <div className="gps-tools">
        <button aria-label="Zoom in" onClick={() => layers.current.map.zoomIn()}>
          <Plus />
        </button>
        <button aria-label="Zoom out" onClick={() => layers.current.map.zoomOut()}>
          <Minus />
        </button>
        <button aria-label="Centre on rider" aria-pressed={follow} onClick={centre}>
          <LocateFixed />
        </button>
      </div>
      {fault && (
        <button
          className="gps-fault"
          onClick={() => {
            setFault(false)
            layers.current.tiles.redraw()
          }}
        >
          <RefreshCw size={14} /> Map unavailable · Retry
        </button>
      )}
    </div>
  )
}
