import { useState } from 'react'
import { api, send, message, type Show } from '../api'
import { useRemote, ErrorNote } from '../ui'
import { Header, type StudioProps } from './layout'
type Org = {
  name: string
  description: string
  contact: string
  team: { id: string; name: string; role: string }[]
  assignments: { userId: string; eventId: string }[]
}
export function Team({ revision, refresh }: StudioProps) {
  const org = useRemote<Org>('/workspace/organization', revision),
    events = useRemote<Show[]>('/workspace/events', revision),
    audit = useRemote<{ target: string; action: string; occurredAt: string }[]>(
      '/workspace/audit',
      revision,
    ),
    [note, setNote] = useState('')
  async function save(work: () => Promise<unknown>) {
    try {
      await work()
      setNote('Changes saved.')
      refresh()
    } catch (e) {
      setNote(message(e))
    }
  }
  return (
    <>
      <Header title="Organization and team" subtitle="Public profile and guest-list assignments" />
      {org.error && <ErrorNote>{org.error}</ErrorNote>}
      {org.data && (
        <>
          <form
            className="studio-panel form-stack"
            onSubmit={(e) => {
              e.preventDefault()
              const p = Object.fromEntries(new FormData(e.currentTarget))
              void save(() => send('/workspace/organization', p, 'PUT'))
            }}
          >
            {(['name', 'description', 'contact'] as const).map((k, i) => (
              <label key={k}>
                {['Public name', 'Description', 'Public contact channel'][i]}
                <input
                  name={k}
                  required={k === 'name'}
                  maxLength={k === 'name' ? 100 : k === 'contact' ? 160 : 500}
                  defaultValue={org.data![k]}
                />
              </label>
            ))}
            <button className="btn primary">Save organization</button>
          </form>
          <section className="studio-panel">
            <h2>Team members</h2>
            {org.data.team.map((m) => (
              <div key={m.id}>
                <strong>{m.name}</strong> · {m.role}
                {m.role === 'staff' && (
                  <>
                    {' '}
                    ·{' '}
                    {org
                      .data!.assignments.filter((a) => a.userId === m.id)
                      .map((a) => events.data?.find((e) => e.id === a.eventId)?.name)
                      .join(', ') || 'No assigned events'}{' '}
                    <button
                      className="text-link"
                      onClick={() =>
                        save(() => api('/workspace/team/' + m.id, { method: 'DELETE' }))
                      }
                    >
                      Remove staff member
                    </button>
                  </>
                )}
              </div>
            ))}
          </section>
          <form
            className="studio-panel form-stack"
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              void save(() =>
                send('/workspace/team', { email: f.get('email'), events: f.getAll('events') }),
              )
            }}
          >
            <h2>Set staff assignments</h2>
            <label>
              Registered account email
              <input type="email" name="email" required />
            </label>
            <label>
              Assigned events (multiple selection)
              <select multiple name="events">
                {events.data?.map((e) => (
                  <option value={e.id} key={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </label>
            <button className="btn outline">Save assignments</button>
          </form>
        </>
      )}
      {note && <p role="status">{note}</p>}
      <section className="studio-panel">
        <h2>Recent changes</h2>
        {audit.data?.length ? (
          audit.data.map((a, i) => (
            <p key={i}>
              {a.occurredAt} · {a.action} · {a.target}
            </p>
          ))
        ) : (
          <p>No recorded changes.</p>
        )}
      </section>
    </>
  )
}
export function Drafts({ revision, refresh }: StudioProps) {
  const drafts = useRemote<{ id: string; name: string; venue: string }[]>(
      '/workspace/drafts',
      revision,
    ),
    events = useRemote<Show[]>('/workspace/events', revision),
    [note, setNote] = useState('')
  async function work(path: string, body: unknown) {
    try {
      await send(path, body)
      refresh()
      setNote('Saved.')
    } catch (e) {
      setNote(message(e))
    }
  }
  return (
    <>
      <Header title="Event drafts" subtitle="Reuse an event’s details for a new performance." />
      <form
        className="studio-panel form-stack"
        onSubmit={(e) => {
          e.preventDefault()
          void work(
            '/workspace/events/' + new FormData(e.currentTarget).get('source') + '/duplicate',
            {},
          )
        }}
      >
        <label>
          Source event
          <select name="source" required>
            {events.data?.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </label>
        <button className="btn outline">Duplicate to draft</button>
      </form>
      {drafts.error && <ErrorNote>{drafts.error}</ErrorNote>}
      {drafts.data?.map((d) => (
        <form
          key={d.id}
          className="studio-panel form-stack"
          onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            void work('/workspace/drafts/' + d.id + '/publish', {
              startsAt: new Date(f.get('date') + ':00+05:30').toISOString(),
              capacity: Number(f.get('capacity')),
            })
          }}
        >
          <h2>{d.name}</h2>
          <p>{d.venue}</p>
          <label>
            New date and time (IST)
            <input type="datetime-local" name="date" required />
          </label>
          <label>
            New capacity
            <input type="number" name="capacity" min="1" max="1000000" required />
          </label>
          <button className="btn primary">Publish draft</button>
        </form>
      ))}
      {drafts.data?.length === 0 && <p>No unpublished drafts.</p>}
      {note && <p role="status">{note}</p>}
    </>
  )
}
