import { useState } from 'react'
import { currency, dateLabel, timeLabel, message, send, type Show } from './api'
import { ErrorNote, useRemote } from './ui'
import type { Venue } from '../../shared/contracts'
export default function EventPage({
  id,
  book,
  revision,
}: {
  id: string
  book: (s: Show) => void
  revision: number
}) {
  const { data, error } = useRemote<{
    event: Show
    organization: { name: string; contact: string; description: string } | null
    venue: Venue | null
    waiting: boolean
  }>('/events/' + id + '/guide', revision)
  const [joined, setJoined] = useState(false),
    [notice, setNotice] = useState('')
  if (!data)
    return (
      <main id="main" className="wrap subpage">
        {error ? <ErrorNote>{error}</ErrorNote> : <p>Loading event…</p>}
      </main>
    )
  const { event, organization, venue } = data,
    started = Date.parse(event.startsAt) <= Date.now()
  return (
    <main id="main" className="wrap subpage narrow">
      <a className="text-link" href="#discover">
        Back to discovery
      </a>
      <h1>{event.name}</h1>
      <p>{event.description}</p>
      <section className="studio-panel">
        <p>
          {dateLabel(event.startsAt)} · {timeLabel(event.startsAt)} IST ·{' '}
          {currency(event.ticketPrice)} per ticket
        </p>
        <p>
          <a className="text-link" href={'#venue/' + encodeURIComponent(event.venue)}>
            {event.venue}
          </a>{' '}
          · {venue?.neighborhood || venue?.address}
        </p>
        <p>{venue?.accessibility || 'Accessibility details pending.'}</p>
        <p>{event.policy}</p>
        <button
          className="btn primary"
          disabled={!event.seatsAvailable || started}
          onClick={() => book(event)}
        >
          {started
            ? 'Event started'
            : event.seatsAvailable
              ? 'Book tickets · ' + event.seatsAvailable + ' available'
              : 'Sold out'}
        </button>
        {!started && !event.seatsAvailable && (
          <button
            className="btn outline"
            disabled={joined || data.waiting}
            onClick={async () => {
              try {
                await send('/events/' + id + '/waitlist', {})
                setJoined(true)
              } catch (e) {
                setNotice(message(e))
              }
            }}
          >
            {joined || data.waiting ? 'On the waitlist' : 'Join waitlist'}
          </button>
        )}
        {notice && <ErrorNote>{notice}</ErrorNote>}
      </section>
      {organization && (
        <section className="studio-panel">
          <h2>{organization.name}</h2>
          <p>{organization.description}</p>
          <p>{organization.contact}</p>
        </section>
      )}
    </main>
  )
}
