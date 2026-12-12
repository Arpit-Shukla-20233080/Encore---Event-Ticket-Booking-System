import { VenueMap } from './Map'
import type { Venue } from '../../shared/contracts'
import EventCard from './EventCard'
import { Trending } from './Library'
import type { Feed } from '../../shared/contracts'
import { useEffect, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Grid2X2,
  MapPin,
  Music2,
  Search,
  SlidersHorizontal,
  Ticket,
  X,
  MicVocal,
  Drama,
  Flag,
  Palette,
} from 'lucide-react'
import { dateLabel, unavailable, type Show } from './api'
import { Empty, Modal, Poster, Retry, useRemote } from './ui'
const categoryIcons: Record<string, typeof Music2> = {
  Music: Music2,
  Conference: MicVocal,
  Theatre: Drama,
  Sports: Flag,
  Arts: Palette,
}
type Filters = {
  neighborhood: string
  stepFree: string
  venue: string
  dateFrom: string
  dateTo: string
  minPrice: string
  maxPrice: string
}
const defaults: Filters = {
  neighborhood: '',
  stepFree: '',
  venue: '',
  dateFrom: '',
  dateTo: '',
  minPrice: '',
  maxPrice: '',
}

function FilterForm({
  value,
  onApply,
  close,
}: {
  value: Filters
  onApply: (f: Filters) => void
  close: () => void
}) {
  const [draft, set] = useState(value)
  const [error, setError] = useState('')
  const change = (field: keyof Filters, v: string) => set((d) => ({ ...d, [field]: v }))
  function apply(e: FormEvent) {
    e.preventDefault()
    if (draft.dateFrom && draft.dateTo && draft.dateFrom > draft.dateTo) {
      setError('Choose an end date on or after the start date.')
      return
    }
    if (draft.minPrice && draft.maxPrice && Number(draft.minPrice) > Number(draft.maxPrice)) {
      setError('Maximum price must be at least the minimum.')
      return
    }
    onApply(draft)
  }
  return (
    <Modal title="Filter events" onClose={close}>
      <form className="form-stack" onSubmit={apply}>
        <label>
          Venue
          <input
            value={draft.venue}
            onChange={(e) => change('venue', e.target.value)}
            placeholder="Any venue"
          />
        </label>
        <label>
          Neighborhood
          <input
            value={draft.neighborhood}
            onChange={(e) => change('neighborhood', e.target.value)}
            placeholder="Any neighborhood"
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={!!draft.stepFree}
            onChange={(e) => change('stepFree', e.target.checked ? '1' : '')}
          />{' '}
          Wheelchair-accessible entrance
        </label>
        <div className="fields-two">
          <label>
            From date
            <input
              type="date"
              value={draft.dateFrom}
              onChange={(e) => change('dateFrom', e.target.value)}
            />
          </label>
          <label>
            To date
            <input
              type="date"
              value={draft.dateTo}
              min={draft.dateFrom}
              onChange={(e) => change('dateTo', e.target.value)}
            />
          </label>
        </div>
        <div className="fields-two">
          <label>
            Minimum price (₹)
            <input
              type="number"
              min="0"
              step=".01"
              placeholder="0"
              value={draft.minPrice}
              onChange={(e) => change('minPrice', e.target.value)}
            />
          </label>
          <label>
            Maximum price (₹)
            <input
              type="number"
              min="0"
              step=".01"
              placeholder="Any price"
              value={draft.maxPrice}
              onChange={(e) => change('maxPrice', e.target.value)}
            />
          </label>
        </div>
        {error && (
          <p className="error-note" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="button" className="btn outline" onClick={() => set(defaults)}>
            Reset
          </button>
          <button className="btn primary">
            Apply filters
            <ArrowRight size={16} />
          </button>
        </div>
      </form>
    </Modal>
  )
}

function Feature({ show, now, book }: { show: Show; now: number; book: (s: Show) => void }) {
  const blocked = unavailable(show, now)
  return (
    <section
      className={'hero ' + (show.code === 'GLOW-04' ? 'hero-photo' : 'hero-generic')}
      aria-label="Featured event"
    >
      {show.code !== 'GLOW-04' && (
        <div className="hero-poster">
          <Poster show={show} />
        </div>
      )}
      <div className="hero-copy">
        <span className="feature-label">
          <i />
          FEATURED EVENT
        </span>
        <h1>
          {show.name === 'Afterglow Sessions' ? (
            <>
              Afterglow
              <br />
              Sessions<span>.</span>
            </>
          ) : (
            show.name
          )}
        </h1>
        <div className="hero-meta">
          <span>
            <CalendarDays />
            {dateLabel(show.startsAt)}
          </span>
          <b>·</b>
          <span>
            <MapPin />
            {show.venue}
          </span>
        </div>
        <button className="btn hero-cta" disabled={!!blocked} onClick={() => book(show)}>
          {blocked || 'Get tickets'}
          <ArrowUpRight size={16} />
        </button>
      </div>
      <div className="hero-stub" aria-hidden="true">
        <Ticket size={24} />
        <span>{show.code}</span>
        <div className="barcode light" />
      </div>
    </section>
  )
}

export default function Discover({
  catalog,
  revision,
  retry,
  book,
  now,
}: {
  catalog: Show[]
  revision: number
  retry: () => void
  book: (s: Show) => void
  now: number
}) {
  const [q, setQ] = useState(''),
    [query, setQuery] = useState(''),
    [category, setCategory] = useState('')
  const [filters, setFilters] = useState(defaults),
    [open, setOpen] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setQuery(q.trim()), 160)
    return () => clearTimeout(timer)
  }, [q])
  const params = new URLSearchParams()
  if (query) params.set('q', query)
  if (category) params.set('category', category)
  for (const [key, value] of Object.entries(filters)) {
    if (value)
      params.set(
        key,
        key === 'dateFrom'
          ? value + 'T00:00:00+05:30'
          : key === 'dateTo'
            ? value + 'T23:59:59.999+05:30'
            : value,
      )
  }
  const venues = useRemote<Venue[]>('/venues', revision),
    [mapping, setMapping] = useState(false),
    [pin, setPin] = useState('')
  const feed = useRemote<Feed>('/discovery', revision)
  const result = useRemote<Show[]>('/events/search?' + params, revision)
  const featured = catalog.find((e) => e.code === 'GLOW-04') ?? catalog[0]
  const count = Object.values(filters).filter(Boolean).length
  const filtered = !!(count || q || category)
  function clear() {
    setFilters(defaults)
    setQ('')
    setQuery('')
    setCategory('')
  }
  const availableCategories = Array.from(new Set(catalog.map((s) => s.category)))
  return (
    <main id="main" className="wrap discover">
      {featured && <Feature show={featured} now={now} book={book} />}
      {feed.data && <Trending feed={feed.data} book={book} now={now} />}
      <section className="catalog-section">
        <div className="catalog-heading">
          <div>
            <span className="section-kicker">
              <i /> THE LINEUP
            </span>
            <h2>
              Upcoming events<span>.</span>
            </h2>
          </div>
          <div className="search-tools">
            <button
              className="btn outline"
              aria-pressed={mapping}
              onClick={() => setMapping(!mapping)}
            >
              <MapPin size={16} />
              {mapping ? 'Hide map' : 'Venue map'}
            </button>
            <label className="search-wrap">
              <Search size={17} />
              <input
                aria-label="Search events"
                type="search"
                placeholder="Search events or venues"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            <button
              className={'btn outline filter-btn ' + (count ? 'selected' : '')}
              onClick={() => setOpen(true)}
              aria-label="Filters"
            >
              <SlidersHorizontal size={16} />
              Filters{count > 0 && <b>{count}</b>}
            </button>
          </div>
        </div>
        <nav aria-label="Event categories" className="categories">
          <button aria-pressed={!category} onClick={() => setCategory('')}>
            <Grid2X2 />
            All events
          </button>
          {availableCategories.map((c) => {
            const Icon = categoryIcons[c] || Ticket
            return (
              <button key={c} aria-pressed={category === c} onClick={() => setCategory(c)}>
                <Icon />
                {c}
              </button>
            )
          })}
          {filtered && (
            <button className="clear" onClick={clear}>
              <X />
              Clear filters
            </button>
          )}
        </nav>
        {mapping && venues.data && result.data && (
          <VenueMap
            venues={venues.data.filter((v) => result.data!.some((e) => e.venue === v.name))}
            selected={pin}
            onSelect={setPin}
          />
        )}
        <div className="results" aria-live="polite" aria-busy={result.loading}>
          {result.error ? (
            <Retry error={result.error} retry={retry} />
          ) : result.data?.length ? (
            <div className="event-grid">
              {result.data.map((s) => (
                <EventCard
                  highlighted={mapping && pin === s.venue}
                  selectVenue={mapping ? () => setPin(s.venue) : undefined}
                  key={s.id}
                  show={s}
                  now={now}
                  book={book}
                  saved={feed.data?.saved.includes(s.id) ?? false}
                  onSaved={retry}
                />
              ))}
            </div>
          ) : result.loading ? (
            <p className="loading">Loading the lineup…</p>
          ) : (
            <Empty
              title="No events found"
              action={filtered ? 'Clear filters' : undefined}
              onAction={clear}
            >
              {filtered
                ? 'Try a different name, date or price range.'
                : 'Check back for the next announcement.'}
            </Empty>
          )}
        </div>
      </section>
      {open && (
        <FilterForm
          value={filters}
          close={() => setOpen(false)}
          onApply={(f) => {
            setFilters(f)
            setOpen(false)
          }}
        />
      )}
    </main>
  )
}
