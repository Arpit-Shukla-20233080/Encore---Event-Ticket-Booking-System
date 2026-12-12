import { useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight, Check, Minus, Plus, Ticket } from 'lucide-react'
import {
  api,
  ApiError,
  currency,
  dateLabel,
  timeLabel,
  message,
  send,
  type Show,
  type Booking,
  unavailable,
} from './api'
import { Modal, Empty, ErrorNote, Retry, useRemote } from './ui'

export function Checkout({
  event,
  now,
  refresh,
  close,
  viewBookings,
}: {
  event: Show
  now: number
  refresh: () => void
  close: () => void
  viewBookings: () => void
}) {
  const [quantity, setQuantity] = useState('1'),
    [booking, setBooking] = useState<Booking | null>(null)
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const key = useRef(crypto.randomUUID())
  const pending = useRef(false)
  const n = Number(quantity)
  const valid = Number.isInteger(n) && n >= 1 && n <= event.seatsAvailable
  const blocked = unavailable(event, now)
  function change(value: string) {
    setQuantity(value)
    key.current = crypto.randomUUID()
    setError('')
  }
  async function confirm() {
    if (!valid || blocked || pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const b = await send<Booking>(
        '/events/' + event.id + '/book',
        { tickets: n, expectedUnitPrice: event.ticketPrice },
        'POST',
        { 'Idempotency-Key': key.current },
      )
      setBooking(b)
      refresh()
    } catch (e) {
      if (!(e instanceof ApiError) || e.status >= 500) {
        setUncertain(true)
        setError('The confirmation did not arrive. Check whether your tickets were reserved.')
      } else setError(message(e))
      refresh()
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  async function recover() {
    setBusy(true)
    try {
      setBooking(await api<Booking>('/bookings/checkout/' + key.current))
      refresh()
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setUncertain(false)
        setError('No receipt found. Review your quantity and confirm again.')
        refresh()
      } else setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      title={
        booking
          ? booking.status === 'confirmed'
            ? 'You’re on the list.'
            : 'Booking located'
          : uncertain
            ? 'Check your booking'
            : 'Book tickets'
      }
      onClose={close}
      busy={busy}
    >
      {booking ? (
        <div className="success-content">
          <span className="success-mark">
            <Check />
          </span>
          <h3>{booking.event.name}</h3>
          <p>
            {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'} {booking.status} ·{' '}
            {currency(booking.totalPrice)}
          </p>
          <p className="reference">Booking {booking.id.slice(0, 8).toUpperCase()}</p>
          <button className="btn primary w-full" onClick={viewBookings}>
            View my bookings
            <ArrowRight size={16} />
          </button>
        </div>
      ) : uncertain ? (
        <div>
          <ErrorNote>{error}</ErrorNote>
          <button className="btn primary w-full" disabled={busy} onClick={recover}>
            Check booking status
          </button>
        </div>
      ) : (
        <form
          className="checkout"
          onSubmit={(e) => {
            e.preventDefault()
            void confirm()
          }}
        >
          <div className="mini-ticket">
            <Ticket size={21} />
            <div>
              <strong>{event.name}</strong>
              <p>{event.venue}</p>
              <small>
                {dateLabel(event.startsAt)} · {timeLabel(event.startsAt)} IST
              </small>
            </div>
          </div>
          <div className="quantity-line">
            <div>
              <label htmlFor="tickets">Quantity</label>
              <small>{event.seatsAvailable} tickets available</small>
            </div>
            <div className="stepper">
              <button
                type="button"
                disabled={n <= 1 || busy}
                aria-label="Remove one ticket"
                onClick={() => change(String(n - 1))}
              >
                <Minus size={16} />
              </button>
              <input
                id="tickets"
                type="number"
                required
                step="1"
                min="1"
                max={event.seatsAvailable}
                value={quantity}
                onChange={(e) => change(e.target.value)}
                disabled={busy}
              />
              <button
                type="button"
                disabled={n >= event.seatsAvailable || busy}
                aria-label="Add one ticket"
                onClick={() => change(String(n + 1))}
              >
                <Plus size={16} />
              </button>
            </div>
          </div>
          <div className="receipt">
            <span>
              {currency(event.ticketPrice)} × {valid ? n : '—'} tickets
            </span>
            <div>
              <strong>Total</strong>
              <strong>
                {valid ? currency((Math.round(event.ticketPrice * 100) * n) / 100) : '—'}
              </strong>
            </div>
          </div>
          {error && <ErrorNote>{error}</ErrorNote>}
          <button className="btn primary w-full" disabled={!valid || !!blocked || busy}>
            {busy ? 'Confirming…' : blocked || 'Confirm booking'}
            <ArrowRight size={17} />
          </button>
          <p className="fine-print">You can cancel this booking until the event starts.</p>
        </form>
      )}
    </Modal>
  )
}

export default function Bookings({
  revision,
  refresh,
  now,
  discover,
}: {
  revision: number
  refresh: () => void
  now: number
  discover: () => void
}) {
  const result = useRemote<Booking[]>('/bookings/me', revision)
  const [selected, setSelected] = useState<Booking | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  async function cancel() {
    if (!selected || busy) return
    setBusy(true)
    setError('')
    try {
      await send('/bookings/' + selected.id + '/cancel', {})
      setSelected(null)
      refresh()
    } catch (e) {
      setError(message(e))
      refresh()
    } finally {
      setBusy(false)
    }
  }
  return (
    <main id="main" className="wrap subpage">
      <div className="page-title">
        <span className="section-kicker">
          <i />
          TICKET WALLET
        </span>
        <h1>
          My bookings<span>.</span>
        </h1>
      </div>
      {result.error ? (
        <Retry error={result.error} retry={refresh} />
      ) : result.data?.length ? (
        <div className="booking-list">
          {result.data.map((b) => (
            <article className={'booking-card ' + b.status} key={b.id}>
              <div className="ticket-date">
                <span>{dateLabel(b.event.startsAt, { month: 'short' })}</span>
                <strong>{dateLabel(b.event.startsAt, { day: '2-digit' })}</strong>
                <small>{dateLabel(b.event.startsAt, { year: 'numeric' })}</small>
              </div>
              <div className="ticket-info">
                <span className="overline">
                  {b.event.category} · {b.event.code}
                </span>
                <h2>{b.event.name}</h2>
                <p>
                  {b.event.venue} · {timeLabel(b.event.startsAt)} IST
                </p>
                <div className="ticket-numbers">
                  <span>
                    {b.tickets} {b.tickets === 1 ? 'ticket' : 'tickets'} × {currency(b.unitPrice)}
                  </span>
                  <strong>{currency(b.totalPrice)}</strong>
                </div>
                <small>
                  Booked{' '}
                  {dateLabel(b.bookedAt, { day: 'numeric', month: 'short', year: 'numeric' })} ·{' '}
                  {b.id.slice(0, 8).toUpperCase()}
                </small>
              </div>
              <div className="ticket-end">
                <span className={'status ' + b.status}>
                  {b.status === 'confirmed' ? <Check size={13} /> : null}
                  {b.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}
                </span>
                <div className="barcode" aria-hidden="true" />
                {b.status === 'confirmed' && Date.parse(b.event.startsAt) > now && (
                  <button
                    className="text-link"
                    onClick={() => {
                      setError('')
                      setSelected(b)
                    }}
                  >
                    Cancel booking
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : result.loading ? (
        <p className="loading">Loading your tickets…</p>
      ) : (
        <Empty title="Your ticket wallet is empty" action="Discover events" onAction={discover}>
          Your bookings will appear here after checkout.
        </Empty>
      )}
      {selected && (
        <Modal title="Cancel this booking?" onClose={() => setSelected(null)} busy={busy}>
          <p className="modal-copy">
            Release {selected.tickets} {selected.tickets === 1 ? 'ticket' : 'tickets'} for{' '}
            <strong>{selected.event.name}</strong> back to the lineup. This booking will be marked
            cancelled.
          </p>
          {error && <ErrorNote>{error}</ErrorNote>}
          <div className="actions">
            <button className="btn outline" disabled={busy} onClick={() => setSelected(null)}>
              Keep tickets
            </button>
            <button className="btn primary" disabled={busy} onClick={cancel}>
              {busy ? 'Cancelling…' : 'Confirm cancellation'}
              <ArrowUpRight size={16} />
            </button>
          </div>
        </Modal>
      )}
    </main>
  )
}
