import { Header, type StudioProps as Common } from './layout'
import { useState, type FormEvent } from 'react'
import { Tag, Plus } from 'lucide-react'
import type { Promotion, Show } from '../../../shared/contracts'
import { currency, message, send } from '../api'
import { Empty, ErrorNote, Modal, Retry, useRemote } from '../ui'

export default function Promotions({ revision, refresh }: Common) {
  const result = useRemote<Promotion[]>('/workspace/promotions', revision),
    events = useRemote<Show[]>('/workspace/events', revision)
  const [creating, setCreating] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try {
      await send('/workspace/promotions', {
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
      await send('/workspace/promotions/' + p.code, { active: !p.active }, 'PATCH')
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
