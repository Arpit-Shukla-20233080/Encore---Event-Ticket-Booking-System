import { useState, type FormEvent } from 'react'
import { Pencil, Plus, Trash2, TicketPlus } from 'lucide-react'
import { api, currency, dateLabel, send, message, type Show } from './api'
import { Empty, ErrorNote, Modal, Retry, useRemote } from './ui'
import type { Venue } from '../../shared/contracts'
type Action = { type: 'create' } | { type: 'edit' | 'seats' | 'delete'; event: Show }
function editTime(iso: string) {
  return new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 16)
}

function Editor({
  action,
  close,
  saved,
}: {
  action: Action
  close: () => void
  saved: () => void
}) {
  const event = action.type === 'create' ? undefined : action.event
  const venues = useRemote<Venue[]>('/venues', 0)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const heading = {
    create: 'Add event',
    edit: 'Edit event',
    seats: 'Add seats',
    delete: 'Delete event',
  }[action.type]
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try {
      if (action.type === 'delete')
        await api('/workspace/events/' + action.event.id, { method: 'DELETE' })
      else if (action.type === 'seats')
        await send('/workspace/events/' + action.event.id + '/add-seats', {
          seats: Number(f.get('seats')),
        })
      else {
        const body = {
          ...Object.fromEntries(f),
          ticketPrice: Number(f.get('ticketPrice')),
          seatsAvailable: Number(f.get('seatsAvailable')),
          startsAt: new Date(f.get('startsAt') + ':00+05:30').toISOString(),
          version: event?.version,
        }
        await send(
          event ? '/workspace/events/' + event.id : '/workspace/events',
          body,
          event ? 'PUT' : 'POST',
        )
      }
      saved()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      title={heading}
      onClose={close}
      busy={busy}
      wide={action.type === 'edit' || action.type === 'create'}
    >
      <form className="form-stack" onSubmit={submit}>
        {action.type === 'delete' ? (
          <p className="modal-copy">
            Remove <strong>{event?.name}</strong> from discovery? Its booking history will be
            retained.
          </p>
        ) : action.type === 'seats' ? (
          <>
            <p className="modal-copy">
              {event?.name} has {event?.seatsAvailable} seats available.
            </p>
            <label>
              Additional seats
              <input
                name="seats"
                type="number"
                min="1"
                max="1000000"
                step="1"
                defaultValue="1"
                required
              />
            </label>
          </>
        ) : (
          <>
            <label>
              Event name
              <input name="name" defaultValue={event?.name} maxLength={100} required />
            </label>
            <label>
              Description
              <textarea name="description" defaultValue={event?.description} maxLength={1200} />
            </label>
            <div className="fields-two">
              <label>
                Event code
                <input
                  name="code"
                  defaultValue={event?.code}
                  placeholder="e.g. GIG-07"
                  pattern="[A-Za-z0-9][A-Za-z0-9_\-]*"
                  maxLength={32}
                  required
                />
              </label>
              <label>
                Category
                <input
                  list="categories"
                  name="category"
                  defaultValue={event?.category ?? 'Music'}
                  maxLength={40}
                  required
                />
                <datalist id="categories">
                  {['Music', 'Conference', 'Theatre', 'Sports', 'Arts'].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </datalist>
              </label>
            </div>
            <label>
              Venue
              <input
                name="venue"
                list="known-venues"
                defaultValue={event?.venue}
                maxLength={120}
                required
              />
              <datalist id="known-venues">
                {venues.data?.map((v) => (
                  <option key={v.name} value={v.name} />
                ))}
              </datalist>
            </label>
            <label>
              Start time (IST)
              <input
                type="datetime-local"
                name="startsAt"
                defaultValue={event ? editTime(event.startsAt) : ''}
                required
              />
            </label>
            <div className="fields-two">
              <label>
                Ticket price (₹)
                <input
                  name="ticketPrice"
                  type="number"
                  min="0"
                  max="1000000"
                  step=".01"
                  defaultValue={event?.ticketPrice}
                  required
                />
              </label>
              <label>
                Seats available
                <input
                  name="seatsAvailable"
                  type="number"
                  min="0"
                  max="1000000"
                  step="1"
                  defaultValue={event?.seatsAvailable}
                  required
                />
              </label>
            </div>
          </>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="actions">
          <button type="button" className="btn outline" disabled={busy} onClick={close}>
            Close
          </button>
          <button className="btn primary" disabled={busy}>
            {busy
              ? 'Saving…'
              : action.type === 'create' || action.type === 'edit'
                ? 'Save event'
                : heading}
          </button>
        </div>
      </form>
    </Modal>
  )
}
export default function Organizer({
  refresh,
  revision,
}: {
  refresh: () => void
  revision: number
}) {
  const result = useRemote<Show[]>('/workspace/events', revision)
  const [action, setAction] = useState<Action | null>(null)
  function done() {
    setAction(null)
    refresh()
  }
  return (
    <section>
      <div className="page-title heading-row">
        <div>
          <span className="section-kicker">
            <i />
            BOX OFFICE
          </span>
          <h1>
            Event inventory<span>.</span>
          </h1>
        </div>
        <button className="btn primary" onClick={() => setAction({ type: 'create' })}>
          <Plus size={17} />
          Add event
        </button>
      </div>
      {result.error ? (
        <Retry error={result.error} retry={refresh} />
      ) : result.data?.length ? (
        <div className="table-wrap">
          <table>
            <caption className="sr-only">Event inventory</caption>
            <thead>
              <tr>
                {['Event', 'Date (IST)', 'Ticket price', 'Available', 'Actions'].map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.data.map((event) => (
                <tr key={event.id}>
                  <td>
                    <strong>{event.name}</strong>
                    <small>
                      {event.code} · {event.venue}
                    </small>
                  </td>
                  <td>
                    {dateLabel(event.startsAt, { day: 'numeric', month: 'short', year: 'numeric' })}
                  </td>
                  <td>{currency(event.ticketPrice)}</td>
                  <td>{event.seatsAvailable}</td>
                  <td>
                    <div className="row-actions">
                      {(
                        [
                          ['edit', Pencil, 'Edit event'],
                          ['seats', TicketPlus, 'Add seats'],
                          ['delete', Trash2, 'Delete event'],
                        ] as const
                      ).map(([type, Icon, label]) => (
                        <button
                          key={type}
                          aria-label={label}
                          title={label}
                          className="icon-button"
                          onClick={() => setAction({ type, event })}
                        >
                          <Icon size={16} />
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : result.loading ? (
        <p className="loading">Loading inventory…</p>
      ) : (
        <Empty title="No events yet">Add your first event to open the box office.</Empty>
      )}
      {action && (
        <Editor
          action={action}
          saved={done}
          close={() => {
            setAction(null)
            refresh()
          }}
        />
      )}
    </section>
  )
}
