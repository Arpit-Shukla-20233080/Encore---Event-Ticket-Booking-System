import { useState, type FormEvent, type ReactNode } from 'react'
import {
  ArrowDownToLine,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronRight,
  DoorOpen,
  LayoutDashboard,
  MapPin,
  PanelLeft,
  Plus,
  Search,
  Tag,
  Ticket,
  Users,
  Wallet,
} from 'lucide-react'
import type { Guest, Overview, Promotion, Show, Venue } from '../../shared/contracts'
import { currency, dateLabel, message, send } from './api'
import { Empty, ErrorNote, Modal, Retry, useRemote } from './ui'
import Inventory from './Organizer'

const sections = [
  ['overview', 'Overview', LayoutDashboard],
  ['events', 'Event inventory', CalendarDays],
  ['guests', 'Guest list', Users],
  ['venues', 'Venues', MapPin],
  ['promotions', 'Promotions', Tag],
] as const
type Common = { revision: number; refresh: () => void }
function Header({
  title,
  subtitle,
  action,
}: {
  title: string
  subtitle: string
  action?: ReactNode
}) {
  return (
    <div className="studio-head">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {action}
    </div>
  )
}
function Summary({ revision, refresh }: Common) {
  const [period, setPeriod] = useState('current')
  const { data, error } = useRemote<Overview>('/admin/overview?period=' + period, revision)
  if (error) return <Retry error={error} retry={refresh} />
  if (!data) return <p className="loading">Loading sales…</p>
  const peak = Math.max(...data.days.map((d) => d.value), 1)
  return (
    <>
      <Header
        title="Sales overview"
        subtitle="Your box office at a glance."
        action={
          <a className="btn outline" href="#organizer/events">
            Manage events <ArrowUpRight size={15} />
          </a>
        }
      />
      <div className="metrics">
        {(
          [
            [Wallet, 'Booked value', currency(data.bookedValue)],
            [Ticket, 'Confirmed tickets', data.confirmedTickets],
            [CalendarDays, 'Upcoming events', data.upcoming],
            [DoorOpen, 'Guests admitted', data.admittedTickets],
          ] as const
        ).map(([Icon, label, value]) => (
          <div key={label}>
            <Icon size={18} />
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="studio-panels">
        <section className="studio-panel">
          <div className="panel-title">
            <h2>Booking activity</h2>
            <select
              aria-label="Activity period"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            >
              <option value="current">Last 7 days · IST</option>
              <option value="previous">Previous 7 days · IST</option>
            </select>
          </div>
          <div className="bar-chart" aria-label="Daily value of confirmed bookings">
            {data.days.map((d) => (
              <div className="chart-column" key={d.day}>
                <strong>{currency(d.value)}</strong>
                <div className="bar-track">
                  <div className="chart-bar" style={{ height: (100 * d.value) / peak + '%' }} />
                </div>
                <small>{dateLabel(d.day + 'T12:00:00Z', { weekday: 'short' })}</small>
              </div>
            ))}
          </div>
        </section>
        <section className="studio-panel quick">
          <h2>Box office tools</h2>
          {(
            [
              ['guests', 'Guest check-in', 'Find bookings and admit a party', DoorOpen],
              ['promotions', 'Offer manager', 'Publish codes and track redemptions', Tag],
              ['venues', 'Venue directory', 'Update arrival and access details', MapPin],
            ] as const
          ).map(([id, label, sub, Icon]) => (
            <a key={id} href={'#organizer/' + id}>
              <Icon size={17} />
              <span>
                {label}
                <small>{sub}</small>
              </span>
              <ChevronRight size={14} />
            </a>
          ))}
        </section>
      </div>
      <section className="studio-panel">
        <div className="panel-title">
          <h2>Event performance</h2>
          <span>Upcoming inventory</span>
        </div>
        <div className="table-wrap">
          <table>
            <caption className="sr-only">Event performance</caption>
            <thead>
              <tr>
                {['Event', 'Tickets sold', 'Sell-through', 'Booked value'].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.performance.map((e) => {
                const pct =
                  e.available + e.sold ? Math.round((100 * e.sold) / (e.available + e.sold)) : 0
                return (
                  <tr key={e.id}>
                    <td>
                      <a
                        className="performance-link"
                        href={'#organizer/guests/' + e.id}
                        aria-label={'Guest list for ' + e.name}
                      >
                        <strong>{e.name}</strong>
                        <ArrowUpRight size={13} />
                      </a>
                    </td>
                    <td>{e.sold}</td>
                    <td>
                      <div className="sell-through">
                        <meter
                          min="0"
                          max="100"
                          value={pct}
                          aria-label={'Sell-through for ' + e.name}
                        />
                        {pct}%
                      </div>
                    </td>
                    <td>{currency(e.value)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {!data.performance.length && (
          <p className="fine-print">Add an upcoming event to start tracking sales.</p>
        )}
      </section>
    </>
  )
}
function exportGuests(rows: Guest[]) {
  const quote = (v: unknown) => {
    const s = String(v ?? '')
    return '"' + (/^[\s]*[=+@-]|^[\t\r\n]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"'
  }
  const lines = [
    ['Booking', 'Guest', 'Email', 'Event', 'Tickets', 'Status', 'Admitted at'],
    ...rows.map((g) => [g.id, g.name, g.email, g.eventName, g.tickets, g.status, g.admittedAt]),
  ]
  const url = URL.createObjectURL(
    new Blob(['\ufeff' + lines.map((r) => r.map(quote).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = 'encore-guests.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function Guests({ revision, refresh, eventId }: Common & { eventId: string }) {
  const [q, setQ] = useState(''),
    [busy, setBusy] = useState(''),
    [feedback, setFeedback] = useState('')
  const events = useRemote<Show[]>('/admin/events', revision)
  const result = useRemote<Guest[]>(
    '/admin/guests?' + new URLSearchParams({ eventId, q }),
    revision,
  )
  async function admit(id: string) {
    setBusy(id)
    setFeedback('')
    try {
      await send('/admin/guests/' + id + '/check-in', {})
      refresh()
    } catch (e) {
      setFeedback(message(e))
      refresh()
    } finally {
      setBusy('')
    }
  }
  return (
    <>
      <Header
        title="Guest list"
        subtitle="Look up a ticket holder and check in their whole party."
        action={
          <button
            className="btn outline"
            disabled={!result.data?.length || result.loading}
            onClick={() => exportGuests(result.data ?? [])}
          >
            <ArrowDownToLine size={15} />
            Export CSV
          </button>
        }
      />
      <div className="studio-panel">
        <div className="guest-filters">
          <label className="search-wrap">
            <Search size={16} />
            <input
              type="search"
              aria-label="Search guests"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Name, email or booking ID"
            />
          </label>
          <select
            aria-label="Filter guests by event"
            value={eventId}
            onChange={(e) => {
              location.hash = 'organizer/guests' + (e.target.value ? '/' + e.target.value : '')
            }}
          >
            <option value="">All events</option>
            {events.data?.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </div>
        {feedback && <ErrorNote>{feedback}</ErrorNote>}
        {result.error ? (
          <Retry error={result.error} retry={refresh} />
        ) : result.data?.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {['Ticket holder', 'Event', 'Party', 'Admission'].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.data.map((g) => (
                  <tr key={g.id}>
                    <td>
                      <strong>{g.name}</strong>
                      <small>{g.email}</small>
                    </td>
                    <td>
                      {g.eventName}
                      <small>{g.id.slice(0, 8).toUpperCase()}</small>
                    </td>
                    <td>{g.tickets}</td>
                    <td>
                      {g.status === 'cancelled' ? (
                        <span className="status cancelled">Cancelled</span>
                      ) : g.admittedAt ? (
                        <span className="status confirmed">
                          <Check size={12} />
                          Checked in
                        </span>
                      ) : (
                        <button
                          className="btn outline compact"
                          disabled={!!busy}
                          onClick={() => admit(g.id)}
                        >
                          Check in
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          !result.loading && (
            <Empty title="No matching guests">
              Confirmed bookings appear here when tickets are reserved.
            </Empty>
          )
        )}
      </div>
    </>
  )
}
const blankVenue: Venue = { name: '', address: '', arrival: '', accessibility: '', events: 0 }
function Venues({ revision, refresh }: Common) {
  const result = useRemote<Venue[]>('/venues', revision)
  const [editing, setEditing] = useState<Venue | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  function open(v: Venue) {
    setEditing(v)
    setError('')
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await send(
        '/admin/venues',
        { ...Object.fromEntries(new FormData(e.currentTarget)), createOnly: !editing?.name },
        'PUT',
      )
      setEditing(null)
      refresh()
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Header
        title="Venue directory"
        subtitle="Publish arrival instructions and accessibility notes for attendees."
        action={
          <button className="btn primary" onClick={() => open(blankVenue)}>
            <Plus size={16} />
            Add venue
          </button>
        }
      />
      {result.error ? (
        <Retry error={result.error} retry={refresh} />
      ) : (
        <div className="venue-grid">
          {result.data?.map((v) => (
            <article className="venue-card" key={v.name}>
              <div className="venue-top">
                <span className="venue-icon">
                  <MapPin size={19} />
                </span>
                <small>{v.events} upcoming</small>
              </div>
              <h2>{v.name}</h2>
              <p>{v.address || 'Address pending'}</p>
              <div className="venue-notes">
                <strong>Arrival</strong>
                <p>{v.arrival || 'Add arrival instructions.'}</p>
                <strong>Accessibility</strong>
                <p>{v.accessibility || 'Add accessibility information.'}</p>
              </div>
              <button
                className="book-link"
                aria-label={'Edit venue ' + v.name}
                onClick={() => open(v)}
              >
                Edit venue <ArrowUpRight size={14} />
              </button>
            </article>
          ))}
        </div>
      )}
      {editing && (
        <Modal
          title={editing.name ? 'Edit venue' : 'Add venue'}
          onClose={() => setEditing(null)}
          busy={busy}
        >
          <form className="form-stack" onSubmit={save}>
            <label>
              Venue name
              <input
                name="name"
                defaultValue={editing.name}
                readOnly={!!editing.name}
                required
                maxLength={120}
              />
            </label>
            {(
              [
                ['address', 'Address'],
                ['arrival', 'Arrival instructions'],
                ['accessibility', 'Accessibility notes'],
              ] as const
            ).map(([k, label]) => (
              <label key={k}>
                {label}
                <textarea name={k} defaultValue={editing[k]} maxLength={500} rows={2} />
              </label>
            ))}
            {error && <ErrorNote>{error}</ErrorNote>}
            <button className="btn primary" disabled={busy}>
              Save venue
            </button>
          </form>
        </Modal>
      )}
    </>
  )
}
function Promotions({ revision, refresh }: Common) {
  const result = useRemote<Promotion[]>('/admin/promotions', revision),
    events = useRemote<Show[]>('/admin/events', revision)
  const [creating, setCreating] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try {
      await send('/admin/promotions', {
        code: f.get('code'),
        percent: Number(f.get('percent')),
        minSpend: Number(f.get('minSpend')),
        limit: Number(f.get('limit')),
        eventId: f.get('eventId') || null,
      })
      setCreating(false)
      refresh()
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }
  async function toggle(p: Promotion) {
    setBusy(true)
    setError('')
    try {
      await send('/admin/promotions/' + p.code, { active: !p.active }, 'PATCH')
      refresh()
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Header
        title="Promotions"
        subtitle="Manage checkout offers and follow their lifetime redemptions."
        action={
          <button
            className="btn primary"
            onClick={() => {
              setError('')
              setCreating(true)
            }}
          >
            <Plus size={16} />
            Create offer
          </button>
        }
      />
      {error && !creating && <ErrorNote>{error}</ErrorNote>}
      {result.error ? (
        <Retry error={result.error} retry={refresh} />
      ) : (
        <div className="offer-grid">
          {result.data?.map((p) => (
            <article className="offer-card" key={p.code}>
              <div className="offer-top">
                <Tag size={20} />
                <span className={'status ' + (p.active ? 'confirmed' : 'cancelled')}>
                  {p.active ? 'Active' : 'Paused'}
                </span>
              </div>
              <h2>{p.percent}% off</h2>
              <strong className="code-tag">{p.code}</strong>
              <p>
                {p.eventId
                  ? (events.data?.find((e) => e.id === p.eventId)?.name ?? 'Archived event')
                  : 'All events'}{' '}
                · Minimum {currency(p.minSpend)}
              </p>
              <div className="offer-bottom">
                <small>
                  {p.used} / {p.limit} used
                </small>
                <button className="text-link" disabled={busy} onClick={() => toggle(p)}>
                  {p.active ? 'Pause offer' : 'Resume offer'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      {result.data?.length === 0 && (
        <Empty title="No offers yet">Create a coupon for one event or the entire lineup.</Empty>
      )}
      {creating && (
        <Modal title="Create offer" onClose={() => setCreating(false)} busy={busy}>
          <form className="form-stack" onSubmit={submit}>
            <label>
              Coupon code
              <input
                name="code"
                placeholder="e.g. OPENING15"
                minLength={2}
                maxLength={24}
                required
              />
            </label>
            <div className="fields-two">
              <label>
                Discount percentage
                <input name="percent" type="number" min={1} max={100} defaultValue={10} required />
              </label>
              <label>
                Minimum spend (₹)
                <input name="minSpend" type="number" min={0} step=".01" defaultValue={0} required />
              </label>
            </div>
            <label>
              Redemption limit
              <input name="limit" type="number" min={1} max={1000000} defaultValue={100} required />
            </label>
            <label>
              Applies to
              <select name="eventId">
                <option value="">All events</option>
                {events.data?.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </label>
            {error && <ErrorNote>{error}</ErrorNote>}
            <button className="btn primary" disabled={busy}>
              Publish offer
            </button>
          </form>
        </Modal>
      )}
    </>
  )
}
export default function Studio({ page, ...props }: Common & { page: string }) {
  const tab = page.split('/')[1] || 'overview'
  return (
    <main id="main" className="wrap studio">
      <aside className="studio-sidebar">
        <div className="studio-brand">
          <PanelLeft size={20} />
          <strong>Encore Studio</strong>
        </div>
        <nav aria-label="Organizer workspace">
          {sections.map(([id, name, Icon]) => (
            <a
              key={id}
              href={id === 'overview' ? '#organizer' : '#organizer/' + id}
              aria-current={id === tab ? 'page' : undefined}
            >
              <Icon size={17} />
              {name}
            </a>
          ))}
        </nav>
      </aside>
      <div className="studio-content">
        {tab === 'events' ? (
          <Inventory {...props} />
        ) : tab === 'guests' ? (
          <Guests {...props} eventId={page.split('/')[2] ?? ''} />
        ) : tab === 'venues' ? (
          <Venues {...props} />
        ) : tab === 'promotions' ? (
          <Promotions {...props} />
        ) : (
          <Summary {...props} />
        )}
      </div>
    </main>
  )
}
