import { Header, type StudioProps as Common } from './layout'
import { useState } from 'react'
import { ArrowDownToLine, Check, Search } from 'lucide-react'
import type { Guest, Show } from '../../../shared/contracts'
import { message, send } from '../api'
import { Empty, ErrorNote, Retry, useRemote } from '../ui'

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
export default function Guests({ revision, refresh, eventId }: Common & { eventId: string }) {
  const [page, setPage] = useState(0)
  const [q, setQ] = useState(''),
    [busy, setBusy] = useState(''),
    [feedback, setFeedback] = useState('')
  const events = useRemote<Show[]>('/workspace/events', revision)
  const result = useRemote<Guest[]>(
    '/workspace/guests?' + new URLSearchParams({ eventId, q }),
    revision,
  )
  async function admit(id: string) {
    setBusy(id)
    setFeedback('')
    try {
      await send('/workspace/guests/' + id + '/check-in', {})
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
              onChange={(e) => {
                setPage(0)
                setQ(e.target.value)
              }}
              placeholder="Name, email or booking ID"
            />
          </label>
          <select
            aria-label="Filter guests by event"
            value={eventId}
            onChange={(e) => {
              setPage(0)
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
                {result.data.slice(page * 30, page * 30 + 30).map((g) => (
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
            <div className="map-tools">
              <button className="btn outline" disabled={!page} onClick={() => setPage(page - 1)}>
                Previous guests
              </button>
              <span>
                Page {page + 1} of {Math.ceil(result.data.length / 30)}
              </span>
              <button
                className="btn outline"
                disabled={(page + 1) * 30 >= result.data.length}
                onClick={() => setPage(page + 1)}
              >
                Next guests
              </button>
            </div>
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
