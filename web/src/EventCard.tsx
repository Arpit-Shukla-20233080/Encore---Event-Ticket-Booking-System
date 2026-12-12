import { useState } from 'react'
import { ArrowUpRight, Bookmark, CalendarDays, DoorOpen, MapPin, Accessibility } from 'lucide-react'
import { currency, dateLabel, timeLabel, send, api, message, unavailable, type Show } from './api'
import type { Venue } from '../../shared/contracts'
import { ErrorNote, Modal, Poster, useRemote } from './ui'

function VenueGuide({ show, close }: { show: Show; close: () => void }) {
  const { data, error, loading } = useRemote<Venue[]>('/venues', 0),
    v = data?.find((v) => v.name === show.venue)
  return (
    <Modal title={show.venue} onClose={close}>
      <div className="guide-banner">
        <MapPin size={25} />
        <div>
          <strong>Venue guide</strong>
          <small>
            {show.name} · {dateLabel(show.startsAt)}
          </small>
        </div>
      </div>
      {error ? (
        <ErrorNote>{error}</ErrorNote>
      ) : loading ? (
        <p>Loading venue details…</p>
      ) : (
        <>
          <a className="text-link" href={'#venue/' + encodeURIComponent(show.venue)}>
            Open venue map and directions
          </a>
          <dl className="guide-lines">
            {(
              [
                [MapPin, 'Location', v?.address],
                [DoorOpen, 'Arrival', v?.arrival],
                [Accessibility, 'Accessibility', v?.accessibility],
              ] as const
            ).map(([Icon, title, value]) => (
              <div key={title}>
                <Icon size={17} />
                <div>
                  <dt>{title}</dt>
                  <dd>{value || 'Details pending from the organizer.'}</dd>
                </div>
              </div>
            ))}
          </dl>
        </>
      )}
    </Modal>
  )
}
export default function EventCard({
  show,
  now,
  book,
  saved,
  onSaved,
  reason,
  highlighted,
  selectVenue,
}: {
  show: Show
  now: number
  book: (s: Show) => void
  saved: boolean
  onSaved: () => void
  highlighted?: boolean
  selectVenue?: () => void
  reason?: string
}) {
  const [venue, setVenue] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const [joined, setJoined] = useState(false)
  const blocked = unavailable(show, now)
  async function toggle() {
    setBusy(true)
    setError('')
    try {
      if (saved) await api('/me/saved/' + show.id, { method: 'DELETE' })
      else await send('/me/saved/' + show.id, {}, 'PUT')
      onSaved()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <article className={'event-card' + (highlighted ? ' highlighted' : '')}>
      <div className="card-art">
        <Poster show={show} />
        <span className="date-stamp">
          <small>{dateLabel(show.startsAt, { month: 'short' })}</small>
          <strong>{dateLabel(show.startsAt, { day: '2-digit' })}</strong>
        </span>
        <button
          className={'save-show ' + (saved ? 'is-saved' : '')}
          aria-label={(saved ? 'Unsave ' : 'Save ') + show.name}
          aria-pressed={saved}
          disabled={busy}
          onClick={toggle}
        >
          <Bookmark size={15} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="card-body">
        {reason && <p className="match-reason">{reason}</p>}
        <div className="category-label">
          <i className={'cat-dot cat-' + show.category.toLowerCase()} />
          {show.category}
        </div>
        <h3>
          <a href={'#event/' + show.id}>{show.name}</a>
        </h3>
        {selectVenue && (
          <button className="text-link" onClick={selectVenue}>
            Select on map
          </button>
        )}
        <div className="card-details">
          <button
            className="venue-link"
            aria-label={'Venue details for ' + show.venue}
            onClick={() => setVenue(true)}
          >
            <MapPin />
            {show.venue}
            <ArrowUpRight size={11} />
          </button>
          <span>
            <CalendarDays />
            {dateLabel(show.startsAt)} · {timeLabel(show.startsAt)} IST
          </span>
        </div>
        {blocked === 'Sold out' && (
          <button
            className="text-link"
            disabled={joined}
            onClick={async () => {
              try {
                await send('/events/' + show.id + '/waitlist', {})
                setJoined(true)
              } catch (e) {
                setError(message(e))
              }
            }}
          >
            {joined ? 'On the waitlist' : 'Join waitlist'}
          </button>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="card-bottom">
          <strong>
            {show.ticketPrice ? currency(show.ticketPrice) : 'Free'}
            <small> / ticket</small>
          </strong>
          <button className="book-link" disabled={!!blocked} onClick={() => book(show)}>
            {blocked || 'Book tickets'}
            {!blocked && <ArrowUpRight size={15} />}
          </button>
        </div>
      </div>
      {venue && <VenueGuide show={show} close={() => setVenue(false)} />}
    </article>
  )
}
