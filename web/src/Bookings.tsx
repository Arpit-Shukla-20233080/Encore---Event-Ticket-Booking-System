import { useState } from 'react'
import { ArrowUpRight, Check } from 'lucide-react'
import { request, currency, dateLabel, timeLabel, message, send, type Booking } from './api'
import { Modal, Empty, ErrorNote, Retry, useRemote } from './ui'

export default function Bookings({
  revision,
  receiptId,
  refresh,
  now,
  discover,
}: {
  receiptId?: string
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
          {receiptId && (
            <a className="text-link" href="#bookings">
              All bookings
            </a>
          )}
          {receiptId && !result.data.some((b) => b.id === receiptId) && <p>Receipt unavailable.</p>}
          {result.data
            .filter((b) => !receiptId || b.id === receiptId)
            .map((b) => (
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
                    <strong>{currency(b.payment?.amount ?? b.totalPrice)}</strong>
                  </div>
                  {b.payment && (
                    <div className="wallet-payment">
                      {b.payment.status === 'refunded' ? 'Refunded' : 'Paid'}{' '}
                      {currency(b.payment.amount)} · Demo{' '}
                      {b.payment.instrument.replace('test_', '')}
                      {b.payment.coupon
                        ? ' · ' + b.payment.coupon + ' saved ' + currency(b.payment.discount)
                        : ''}
                      <small>{b.payment.reference}</small>
                    </div>
                  )}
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
                  {b.status === 'confirmed' && (
                    <a
                      className="text-link"
                      download
                      href={'/api/bookings/' + b.id + '/calendar'}
                      onClick={async (event) => {
                        if (import.meta.env.MODE !== 'pages') return
                        event.preventDefault()
                        const res = await request('/bookings/' + b.id + '/calendar')
                        if (!res.ok) return
                        const url = URL.createObjectURL(await res.blob())
                        const link = document.createElement('a')
                        link.href = url
                        link.download = 'encore-event.ics'
                        link.click()
                        setTimeout(() => URL.revokeObjectURL(url), 1000)
                      }}
                    >
                      Add to calendar
                    </a>
                  )}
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
