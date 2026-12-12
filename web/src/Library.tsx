import { useState, type FormEvent } from 'react'
import {
  Bookmark,
  Check,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  ArrowUpRight,
} from 'lucide-react'
import type { Feed, Preferences, Show } from '../../shared/contracts'
import { currency, message, send, unavailable } from './api'
import { Empty, ErrorNote, Modal, Retry, useRemote } from './ui'
import EventCard from './EventCard'

export function Trending({
  feed,
  book,
  now,
}: {
  feed: Feed
  book: (s: Show) => void
  now: number
}) {
  return (
    <section className="trend-strip" aria-label="Trending this week">
      <div className="trend-label">
        <TrendingUp size={18} />
        <h2>Trending this week</h2>
      </div>
      {feed.trending.length ? (
        <ol>
          {feed.trending.map(({ event, tickets }, i) => (
            <li key={event.id}>
              <button disabled={!!unavailable(event, now)} onClick={() => book(event)}>
                <b>{String(i + 1).padStart(2, '0')}</b>
                <span>
                  {event.name}
                  <small>{tickets} tickets booked</small>
                </span>
                <ArrowUpRight size={13} />
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p>Rankings appear as tickets are booked this week.</p>
      )}
    </section>
  )
}
function Interests({
  preferences,
  categories,
  close,
  done,
}: {
  preferences: Preferences
  categories: string[]
  close: () => void
  done: () => void
}) {
  const [picked, setPicked] = useState(preferences.categories),
    [price, setPrice] = useState(preferences.maxPrice?.toString() ?? '')
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await send(
        '/me/preferences',
        { categories: picked, maxPrice: price === '' ? null : Number(price) },
        'PUT',
      )
      done()
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title="Your interests" onClose={close} busy={busy}>
      <form className="form-stack" onSubmit={save}>
        <fieldset className="interest-options">
          <legend>Favorite categories</legend>
          {Array.from(new Set([...categories, ...preferences.categories])).map((c) => (
            <label key={c}>
              <input
                type="checkbox"
                checked={picked.includes(c)}
                onChange={(e) =>
                  setPicked(e.target.checked ? [...picked, c] : picked.filter((x) => x !== c))
                }
              />
              {c}
            </label>
          ))}
        </fieldset>
        <label>
          Maximum ticket price (₹)
          <input
            type="number"
            value={price}
            min="0"
            max="1000000"
            step=".01"
            placeholder="Any price"
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
        {error && <ErrorNote>{error}</ErrorNote>}
        <button className="btn primary" disabled={busy}>
          Save preferences <Check size={15} />
        </button>
      </form>
    </Modal>
  )
}
export default function Library({
  catalog,
  revision,
  refresh,
  book,
  now,
}: {
  catalog: Show[]
  revision: number
  refresh: () => void
  book: (s: Show) => void
  now: number
}) {
  const { data, error } = useRemote<Feed>('/discovery', revision),
    [saved, setSaved] = useState(false),
    [editing, setEditing] = useState(false)
  if (error)
    return (
      <main id="main" className="wrap subpage">
        <Retry error={error} retry={refresh} />
      </main>
    )
  if (!data)
    return (
      <main id="main" className="wrap loading">
        Loading your picks…
      </main>
    )
  const prefs = data.preferences,
    items = saved
      ? catalog.filter((s) => data.saved.includes(s.id)).map((event) => ({ event, reason: '' }))
      : data.recommended
  return (
    <main id="main" className="wrap subpage library">
      <div className="library-head">
        <div>
          <span className="section-kicker">
            <i />
            YOUR EVENT GUIDE
          </span>
          <h1>
            For you<span>.</span>
          </h1>
          <p>
            {prefs.categories.length
              ? prefs.categories.join(' · ')
              : 'Choose the categories you love to personalize your picks.'}
            {prefs.maxPrice !== null ? ' · Up to ' + currency(prefs.maxPrice) : ''}
          </p>
        </div>
        <button className="btn outline" onClick={() => setEditing(true)}>
          <SlidersHorizontal size={16} />
          Edit interests
        </button>
      </div>
      <div className="library-tabs">
        <button aria-pressed={!saved} onClick={() => setSaved(false)}>
          <Sparkles size={16} />
          Recommended
        </button>
        <button aria-pressed={saved} onClick={() => setSaved(true)}>
          <Bookmark size={16} />
          Saved events ({data.saved.length})
        </button>
      </div>
      {items.length ? (
        <div className="event-grid">
          {items.map(({ event, reason }) => (
            <EventCard
              key={event.id}
              show={event}
              reason={reason}
              now={now}
              book={book}
              saved={data.saved.includes(event.id)}
              onSaved={refresh}
            />
          ))}
        </div>
      ) : (
        <Empty
          title={saved ? 'No saved events yet' : 'No matching picks'}
          action={saved ? 'Browse events' : 'Edit interests'}
          onAction={() => (saved ? (location.hash = 'discover') : setEditing(true))}
        >
          {saved
            ? 'Use the bookmark on an event to keep it here.'
            : 'Try a higher ticket budget or check back for new events.'}
        </Empty>
      )}
      {editing && (
        <Interests
          preferences={prefs}
          categories={catalog.map((s) => s.category)}
          close={() => setEditing(false)}
          done={() => {
            setEditing(false)
            refresh()
          }}
        />
      )}
    </main>
  )
}
