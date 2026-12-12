import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CreditCard,
  LockKeyhole,
  Minus,
  Plus,
  Smartphone,
  Tag,
  Ticket,
  Wallet,
} from 'lucide-react'
import {
  api,
  ApiError,
  currency,
  dateLabel,
  message,
  send,
  timeLabel,
  unavailable,
  type Booking,
  type Show,
} from './api'
import type { Promotion, Quote } from '../../shared/contracts'
import { Modal, ErrorNote, useRemote } from './ui'

const instruments = [
  {
    id: 'test_card',
    name: 'Demo debit card',
    detail: 'Visa test card •••• 4242',
    Icon: CreditCard,
  },
  { id: 'test_upi', name: 'UPI', detail: 'encore@demo · test account', Icon: Smartphone },
  { id: 'test_bank', name: 'Net banking', detail: 'Encore Test Bank · demo account', Icon: Wallet },
  { id: 'test_timeout', name: 'Timeout test', detail: 'Simulate a bank timeout', Icon: CreditCard },
  { id: 'test_wallet', name: 'Encore Wallet', detail: 'Demo wallet balance', Icon: Wallet },
  {
    id: 'test_decline',
    name: 'Decline test card',
    detail: 'Simulate a bank decline',
    Icon: CreditCard,
  },
]
type Pending = { event: Show; quote: Quote; method: string; key: string }
export function readPending(userId: string, eventId?: string): Pending | null {
  try {
    const p = JSON.parse(sessionStorage.getItem('encore-pending-' + userId) || 'null')
    return p?.event?.id &&
      p.quote?.id &&
      typeof p.key === 'string' &&
      (!eventId || p.event.id === eventId)
      ? p
      : null
  } catch {
    return null
  }
}
export function Checkout({
  event,
  userId,
  now,
  refresh,
  close,
  viewBookings,
}: {
  event: Show
  userId: string
  now: number
  refresh: () => void
  close: () => void
  viewBookings: () => void
}) {
  const storageKey = 'encore-pending-' + userId
  const restored = useRef(readPending(userId, event.id))
  const [quantity, setQuantity] = useState('1'),
    [coupon, setCoupon] = useState(''),
    [quote, setQuote] = useState<Quote | null>(restored.current?.quote ?? null)
  const [stage, setStage] = useState<'order' | 'payment' | 'approval' | 'unknown'>(
      restored.current ? 'unknown' : 'order',
    ),
    [method, setMethod] = useState(restored.current?.method ?? 'test_card')
  const [booking, setBooking] = useState<Booking | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const key = useRef<string>(restored.current?.key ?? crypto.randomUUID()),
    pending = useRef(false)
  const offers = useRemote<Promotion[]>('/events/' + event.id + '/offers', 0)
  const n = Number(quantity),
    valid = Number.isInteger(n) && n > 0 && n <= event.seatsAvailable
  const blocked = unavailable(event, now)
  const expired = quote && Date.parse(quote.expiresAt) <= now
  const subtotal = valid ? (Math.round(event.ticketPrice * 100) * n) / 100 : 0
  function reset() {
    setQuote(null)
    setError('')
    key.current = crypto.randomUUID()
  }
  async function prepare(code: string, advance: boolean) {
    if (!valid || blocked || pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const q = await send<Quote>('/events/' + event.id + '/quote', {
        tickets: n,
        coupon: code.trim() || undefined,
      })
      setQuote(q)
      setCoupon(q.coupon ?? '')
      key.current = crypto.randomUUID()
      if (advance) setStage('payment')
    } catch (e) {
      setQuote(null)
      setError(message(e))
      refresh()
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  useEffect(() => {
    if (restored.current) void recover()
  }, [])
  async function pay(instrument = method) {
    if (!quote || expired || pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({ event, quote, method: instrument, key: key.current }),
      )
      setBooking(
        await send<Booking>(
          '/events/' + event.id + '/book',
          { tickets: quote.tickets, quoteId: quote.id, instrument },
          'POST',
          { 'Idempotency-Key': key.current },
        ),
      )
      sessionStorage.removeItem(storageKey)
      refresh()
    } catch (e) {
      if (!(e instanceof ApiError) || e.status >= 500) {
        setStage('unknown')
        setError('The confirmation did not arrive. Check whether your tickets were reserved.')
      } else {
        setError(message(e))
        sessionStorage.removeItem(storageKey)
        setStage('payment')
        if (![402, 408].includes(e.status) && instrument !== 'test_cancel') {
          setStage('order')
          setQuote(null)
        }
      }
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
      sessionStorage.removeItem(storageKey)
      refresh()
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setStage('payment')
        setError('No receipt found. You can retry this payment.')
      } else setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  const title = booking
    ? booking.status === 'confirmed'
      ? 'You’re on the list.'
      : 'Booking located'
    : stage === 'approval'
      ? 'Local bank approval'
      : stage === 'payment'
        ? 'Encore Pay'
        : stage === 'unknown'
          ? 'Check your booking'
          : 'Book tickets'
  return (
    <Modal title={title} onClose={close} busy={busy} wide={stage === 'payment' && !booking}>
      {booking ? (
        <div className="success-content">
          <span className="success-mark">
            <Check />
          </span>
          <h3>{booking.event.name}</h3>
          <p>
            {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'} {booking.status} ·{' '}
            {currency(booking.payment?.amount ?? booking.totalPrice)}
          </p>
          {booking.payment && (
            <div className="paid-slip">
              <CheckCircle2 size={17} />
              <span>
                Demo payment {booking.payment.status}
                <small>{booking.payment.reference}</small>
              </span>
            </div>
          )}
          <p className="reference">Booking {booking.id.slice(0, 8).toUpperCase()}</p>
          <button className="btn primary w-full" onClick={viewBookings}>
            View my bookings <ArrowRight size={16} />
          </button>
        </div>
      ) : stage === 'approval' && quote ? (
        <div className="gateway">
          <div className="merchant">
            <div>
              <small>ENCORE PAY · TEST MODE</small>
              <h3>{event.name}</h3>
              <p>{instruments.find((v) => v.id === method)?.name}</p>
            </div>
            <strong>{currency(quote.due)}</strong>
          </div>
          <p>Approve this test order with the selected demo instrument.</p>
          <button className="btn primary w-full" disabled={busy} onClick={() => pay()}>
            {busy ? 'Processing…' : 'Approve payment'}
          </button>
          <button className="text-link" disabled={busy} onClick={() => pay('test_cancel')}>
            Cancel authorization
          </button>
        </div>
      ) : stage === 'unknown' ? (
        <div>
          <ErrorNote>{error}</ErrorNote>
          <button className="btn primary w-full" onClick={recover} disabled={busy}>
            Check booking status
          </button>
        </div>
      ) : stage === 'payment' && quote ? (
        <div className="gateway">
          <div className="merchant">
            <div>
              <span className="merchant-label">
                <LockKeyhole size={13} /> TEST MODE
              </span>
              <h3>{event.name}</h3>
              <small>
                {quote.tickets} {quote.tickets === 1 ? 'ticket' : 'tickets'} · {event.venue}
              </small>
            </div>
            <div className="amount-due">
              <small>Amount payable</small>
              <strong>{currency(quote.due)}</strong>
            </div>
          </div>
          <div className="pay-breakdown">
            <span>
              Ticket subtotal <b>{currency(quote.subtotal)}</b>
            </span>
            {quote.coupon && (
              <span>
                {quote.coupon} <b>−{currency(quote.discount)}</b>
              </span>
            )}
          </div>
          {quote.due > 0 && (
            <fieldset className="instruments">
              <legend>Payment method</legend>
              {instruments.map(({ id, name, detail, Icon }) => (
                <label key={id} className={method === id ? 'chosen' : ''}>
                  <input
                    type="radio"
                    name="instrument"
                    checked={method === id}
                    disabled={busy}
                    onChange={() => {
                      setMethod(id)
                      setError('')
                    }}
                  />
                  <Icon size={19} />
                  <span>
                    {name}
                    <small>{detail}</small>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {quote.due > 0 && (
            <div className={'authorization-note ' + (method === 'test_decline' ? 'decline' : '')}>
              <LockKeyhole size={15} />
              <div>
                <strong>
                  {method === 'test_upi'
                    ? 'UPI authorization'
                    : method === 'test_wallet'
                      ? 'Wallet authorization'
                      : method === 'test_bank'
                        ? 'Net-banking authorization'
                        : method === 'test_timeout'
                          ? 'Timeout simulation'
                          : 'Card authorization'}
                </strong>
                <p>
                  {method === 'test_decline'
                    ? 'This test instrument returns a bank decline.'
                    : method === 'test_upi'
                      ? 'The simulator approves the collect request for encore@demo.'
                      : method === 'test_wallet'
                        ? 'Your test wallet covers this order.'
                        : method === 'test_bank'
                          ? 'Approve using the local test bank.'
                          : method === 'test_timeout'
                            ? 'Approval will time out. Select another instrument to retry.'
                            : 'The simulator authorizes the saved test card ending in 4242.'}
                </p>
              </div>
            </div>
          )}
          <p className="quote-valid">Quote valid until {timeLabel(quote.expiresAt)} IST</p>
          {error && <ErrorNote>{error}</ErrorNote>}
          {expired && (
            <ErrorNote>This quote expired. Return to your order for a new total.</ErrorNote>
          )}
          <button
            className="btn primary w-full"
            disabled={!!expired || busy}
            onClick={() => (quote.due ? setStage('approval') : pay())}
          >
            <LockKeyhole size={15} />
            {busy
              ? 'Authorizing…'
              : quote.due
                ? 'Pay ' + currency(quote.due)
                : 'Confirm free tickets'}
          </button>
          <div className="gateway-foot">
            <button
              disabled={busy}
              onClick={() => {
                setStage('order')
                setError('')
              }}
            >
              <ArrowLeft size={13} />
              Edit order
            </button>
            <small>Simulated payment · No money moves</small>
          </div>
        </div>
      ) : (
        <form
          className="checkout"
          onSubmit={(e) => {
            e.preventDefault()
            void prepare(coupon, true)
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
                aria-label="Remove one ticket"
                disabled={n <= 1 || busy}
                onClick={() => {
                  setQuantity(String(n - 1))
                  reset()
                }}
              >
                <Minus size={16} />
              </button>
              <input
                id="tickets"
                type="number"
                min="1"
                max={event.seatsAvailable}
                step="1"
                required
                value={quantity}
                disabled={busy}
                onChange={(e) => {
                  setQuantity(e.target.value)
                  reset()
                }}
              />
              <button
                type="button"
                aria-label="Add one ticket"
                disabled={n >= event.seatsAvailable || busy}
                onClick={() => {
                  setQuantity(String(n + 1))
                  reset()
                }}
              >
                <Plus size={16} />
              </button>
            </div>
          </div>
          <div className="coupons">
            <label htmlFor="coupon">
              <Tag size={15} />
              Coupon code
            </label>
            <div className="coupon-input">
              <input
                id="coupon"
                value={coupon}
                placeholder="Enter a code"
                maxLength={24}
                disabled={busy}
                onChange={(e) => {
                  setCoupon(e.target.value)
                  reset()
                }}
              />
              <button
                type="button"
                className="btn outline"
                disabled={!coupon.trim() || busy || !valid}
                onClick={() => prepare(coupon, false)}
              >
                Apply
              </button>
            </div>
            <div className="offer-options">
              {offers.data?.map((p) => (
                <button
                  key={p.code}
                  type="button"
                  disabled={!valid || busy || subtotal < p.minSpend}
                  onClick={() => {
                    setCoupon(p.code)
                    void prepare(p.code, false)
                  }}
                >
                  {p.code} · {p.percent}%{p.minSpend > 0 ? ' over ' + currency(p.minSpend) : ' off'}
                </button>
              ))}
            </div>
          </div>
          <div className="receipt">
            <span>
              {currency(event.ticketPrice)} × {valid ? n : '—'} tickets
            </span>
            {quote?.coupon && (
              <p className="saving">
                {quote.coupon} applied · Save {currency(quote.discount)}
              </p>
            )}
            <div>
              <strong>Total</strong>
              <strong>{valid ? currency(quote?.due ?? subtotal) : '—'}</strong>
            </div>
          </div>
          {error && <ErrorNote>{error}</ErrorNote>}
          <button className="btn primary w-full" disabled={!valid || !!blocked || busy}>
            {busy ? 'Checking…' : blocked || 'Continue to payment'}
            <ArrowRight size={17} />
          </button>
          <p className="fine-print">Cancel anytime before the event starts.</p>
        </form>
      )}
    </Modal>
  )
}
