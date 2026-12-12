import { Header, type StudioProps as Common } from './layout'
import { useState, type FormEvent } from 'react'
import { MapPin, ArrowUpRight, Plus } from 'lucide-react'
import type { Venue } from '../../../shared/contracts'
import { message, send } from '../api'
import { ErrorNote, Modal, Retry, useRemote } from '../ui'

const blankVenue: Venue = { name: '', address: '', arrival: '', accessibility: '', events: 0 }
export default function Venues({ revision, refresh }: Common) {
  const result = useRemote<Venue[]>('/workspace/venues', revision)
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
        '/workspace/venues',
        {
          ...Object.fromEntries(new FormData(e.currentTarget)),
          lat: e.currentTarget.latitude.value ? Number(e.currentTarget.latitude.value) : null,
          lng: e.currentTarget.longitude.value ? Number(e.currentTarget.longitude.value) : null,
          stepFree: e.currentTarget.access.checked,
          createOnly: !editing?.name,
        },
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
                ['neighborhood', 'Neighborhood'],
                ['transit', 'Nearby transit'],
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
            <div className="fields-two">
              <label>
                Latitude
                <input
                  type="number"
                  step="any"
                  min="-90"
                  max="90"
                  name="latitude"
                  defaultValue={editing.lat ?? ''}
                />
              </label>
              <label>
                Longitude
                <input
                  type="number"
                  step="any"
                  min="-180"
                  max="180"
                  name="longitude"
                  defaultValue={editing.lng ?? ''}
                />
              </label>
            </div>
            <label>
              <input type="checkbox" name="access" defaultChecked={!!editing.stepFree} />{' '}
              Wheelchair-accessible entrance
            </label>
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
