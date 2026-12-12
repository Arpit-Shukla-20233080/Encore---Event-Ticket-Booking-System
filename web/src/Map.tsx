import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Venue } from '../../shared/contracts'
import { useRemote, ErrorNote } from './ui'
export const directions = (v: Venue) =>
  'https://www.google.com/maps/dir/?api=1&destination=' +
  encodeURIComponent(
    v.lat != null && v.lng != null ? v.lat + ',' + v.lng : v.address + ', Bengaluru',
  )
export function VenueMap({
  venues,
  selected,
  onSelect,
}: {
  venues: Venue[]
  selected: string
  onSelect: (s: string) => void
}) {
  const container = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null),
    pins = useRef(new Map<string, L.Marker>()),
    select = useRef(onSelect)
  select.current = onSelect
  const [notice, setNotice] = useState('')
  const key = JSON.stringify(venues.map((v) => [v.name, v.lat, v.lng]))
  useEffect(() => {
    if (!container.current) return
    const m = L.map(container.current, { scrollWheelZoom: false }).setView([12.97, 77.6], 12)
    map.current = m
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    })
      .on('tileerror', () =>
        setNotice(
          'Map tiles are unavailable. Select a venue below for its address and directions.',
        ),
      )
      .addTo(m)
    const bounds = L.latLngBounds([])
    for (const v of venues) {
      if (v.lat == null || v.lng == null) continue
      const pin = L.marker([v.lat, v.lng], {
        icon: L.divIcon({ className: 'venue-pin', html: '<span></span>', iconSize: [22, 22] }),
        title: v.name,
        alt: v.name,
        keyboard: true,
      }).addTo(m)
      pin.on('click', () => select.current(v.name))
      pins.current.set(v.name, pin)
      bounds.extend([v.lat, v.lng])
    }
    if (bounds.isValid()) m.fitBounds(bounds, { padding: [24, 24], maxZoom: 15 })
    return () => {
      m.remove()
      pins.current.clear()
      map.current = null
    }
  }, [key])
  useEffect(() => {
    for (const [name, p] of pins.current) {
      p.getElement()?.classList.toggle('active', name === selected)
      if (name === selected) map.current?.panTo(p.getLatLng())
    }
  }, [selected, key])
  function near() {
    if (!navigator.geolocation) {
      setNotice('Location is unavailable. Choose a venue below.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const here = L.latLng(coords.latitude, coords.longitude)
        const closest = [...pins.current].sort(
          (a, b) => here.distanceTo(a[1].getLatLng()) - here.distanceTo(b[1].getLatLng()),
        )[0]
        if (closest) {
          select.current(closest[0])
          setNotice('Closest matching venue: ' + closest[0])
        }
      },
      () => setNotice('Location is unavailable. Choose a venue below.'),
      { timeout: 8000 },
    )
  }
  return (
    <section className="map-panel" aria-label="Venue map">
      <div ref={container} className="venue-map" />
      <div className="map-tools">
        <button className="btn outline compact" onClick={near}>
          Near me
        </button>
        <label>
          Selected venue{' '}
          <select value={selected} onChange={(e) => onSelect(e.target.value)}>
            <option value="">Choose a venue</option>
            {venues.map((v) => (
              <option key={v.name}>{v.name}</option>
            ))}
          </select>
        </label>
      </div>
      {notice && <p role="status">{notice}</p>}
      {venues
        .filter((v) => v.name === selected)
        .map((v) => (
          <p key={v.name}>
            <strong>{v.name}</strong> · {v.address} ·{' '}
            <a className="text-link" href={directions(v)} target="_blank" rel="noreferrer">
              Directions
            </a>
          </p>
        ))}
    </section>
  )
}
export function VenuePage({ name }: { name: string }) {
  const v = useRemote<Venue[]>('/venues', 0)
  const venue = v.data?.find((x) => x.name === name)
  return (
    <main id="main" className="wrap subpage">
      <a className="text-link" href="#discover">
        Back to discovery
      </a>
      <h1>{name}</h1>
      {v.error ? (
        <ErrorNote>{v.error}</ErrorNote>
      ) : venue ? (
        <>
          <p>{venue.address}</p>
          <VenueMap venues={[venue]} selected={name} onSelect={() => {}} />
          <dl className="guide-lines">
            {[
              ['Nearest transit', venue.transit],
              ['Entrance', venue.arrival],
              ['Accessibility', venue.accessibility],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v || 'Details pending from the organizer.'}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <p>{v.loading ? 'Loading venue…' : 'Venue guide unavailable.'}</p>
      )}
    </main>
  )
}
