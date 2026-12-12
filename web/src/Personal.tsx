import { useState, type FormEvent } from 'react'
import type { Show } from './api'
import { api, send, message, dateLabel } from './api'
import { useRemote, ErrorNote } from './ui'
type Profile = {
  name: string
  email: string
  phone: string
  language: string
  neighborhood: string
  verified: number
  updates: number
  categories: string[]
  maxPrice: number | null
}
export function ProfilePage({ demo, refresh }: { demo: boolean; refresh: () => void }) {
  const [rev, setRev] = useState(0),
    p = useRemote<Profile>('/me/profile', rev),
    [note, setNote] = useState('')
  async function save(e: FormEvent<HTMLFormElement>, password = false) {
    e.preventDefault()
    const form = e.currentTarget,
      f = new FormData(form)
    try {
      if (password) {
        await send('/me/password', { current: f.get('current'), password: f.get('password') })
        form.reset()
      } else {
        await send(
          '/me/profile',
          {
            ...Object.fromEntries(f),
            updates: f.has('updates'),
            categories: String(f.get('interests'))
              .split(',')
              .map((x) => x.trim())
              .filter(Boolean),
            maxPrice: f.get('maxPrice') ? Number(f.get('maxPrice')) : null,
          },
          'PUT',
        )
        setRev(rev + 1)
        refresh()
      }
      setNote(password ? 'Password changed.' : 'Profile saved.')
    } catch (e) {
      setNote(message(e))
    }
  }
  return (
    <main id="main" className="wrap subpage">
      <h1>Your profile</h1>
      {p.error ? (
        <ErrorNote>{p.error}</ErrorNote>
      ) : p.data ? (
        <div className="account-grid">
          <form className="studio-panel form-stack" onSubmit={save}>
            <h2>Attendee details</h2>
            <p>
              {p.data.email} · {p.data.verified ? 'Verified' : 'Awaiting verification'}
            </p>
            {demo && !p.data.verified && (
              <button
                type="button"
                className="text-link"
                onClick={async () => {
                  try {
                    await send('/me/verify', {})
                    location.hash = 'mailbox'
                  } catch (e) {
                    setNote(message(e))
                  }
                }}
              >
                Send verification link to development mailbox
              </button>
            )}
            {(
              [
                ['name', 'Display name'],
                ['phone', 'Contact number'],
                ['language', 'Preferred language'],
                ['neighborhood', 'Neighborhood'],
              ] as const
            ).map(([k, l]) => (
              <label key={k}>
                {l}
                <input
                  name={k}
                  defaultValue={p.data![k]}
                  required={k === 'name'}
                  maxLength={k === 'name' ? 80 : 100}
                />
              </label>
            ))}
            <label>
              Interests (comma-separated)
              <input name="interests" defaultValue={p.data.categories.join(', ')} />
            </label>
            <label>
              Maximum ticket budget (₹)
              <input
                type="number"
                name="maxPrice"
                min="0"
                step=".01"
                defaultValue={p.data.maxPrice ?? ''}
              />
            </label>
            <label>
              <input type="checkbox" name="updates" defaultChecked={!!p.data.updates} /> Receive
              event updates
            </label>
            <button className="btn primary">Save profile</button>
          </form>
          <form className="studio-panel form-stack" onSubmit={(e) => save(e, true)}>
            <h2>Change password</h2>
            <label>
              Current password
              <input type="password" autoComplete="current-password" name="current" required />
            </label>
            <label>
              New password
              <input
                type="password"
                name="password"
                autoComplete="new-password"
                minLength={10}
                maxLength={128}
                required
              />
            </label>
            <button className="btn outline">Change password</button>
          </form>
        </div>
      ) : (
        <p>Loading profile…</p>
      )}
      {note && <p role="status">{note}</p>}
    </main>
  )
}
export function AccountFlow({ page, back }: { page: string; back: string }) {
  const [note, setNote] = useState(''),
    [done, setDone] = useState(false),
    mail = useRemote<{ email: string; token: string; purpose: string; expires: number }[]>(
      page === 'mailbox' ? '/account/mailbox' : '/config',
      0,
    )
  const [action, token] = page.split('/')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const values = Object.fromEntries(new FormData(e.currentTarget))
    try {
      await send(action === 'recover' ? '/account/recover' : '/account/consume', {
        ...values,
        token,
      })
      setDone(true)
      setNote(
        action === 'recover'
          ? 'If the account exists, a recovery link is ready in the development mailbox.'
          : action === 'verify'
            ? 'Email verified.'
            : 'Password reset. Sign in with your new password.',
      )
    } catch (e) {
      setNote(message(e))
    }
  }
  return (
    <main className="wrap subpage narrow">
      <a className="text-link" href={back}>
        Return to Encore
      </a>
      <h1>
        {action === 'mailbox'
          ? 'Development mailbox'
          : action === 'recover'
            ? 'Recover your account'
            : action === 'verify'
              ? 'Verify your email'
              : 'Reset password'}
      </h1>
      {action === 'mailbox' ? (
        <section className="studio-panel">
          <p>Local demo mail · Links expire after 15 minutes.</p>
          {mail.error && <ErrorNote>{mail.error}</ErrorNote>}
          {mail.data?.length ? (
            mail.data.map((m) => (
              <p key={m.token}>
                <a className="text-link" href={'#' + m.purpose + '/' + m.token}>
                  {m.purpose === 'verify' ? 'Verify email' : 'Reset password'} for {m.email}
                </a>
              </p>
            ))
          ) : (
            <p>No active messages.</p>
          )}
        </section>
      ) : (
        !done && (
          <form className="studio-panel form-stack" onSubmit={submit}>
            {action === 'recover' ? (
              <label>
                Account email
                <input type="email" name="email" required />
              </label>
            ) : action === 'reset' ? (
              <label>
                New password
                <input type="password" name="password" minLength={10} maxLength={128} required />
              </label>
            ) : null}
            <button className="btn primary">
              {action === 'recover'
                ? 'Send recovery link'
                : action === 'verify'
                  ? 'Verify email'
                  : 'Set password'}
            </button>
          </form>
        )
      )}
      {note && <p role="status">{note}</p>}
      {action === 'recover' && (
        <a className="text-link" href="#mailbox">
          Open development mailbox
        </a>
      )}
    </main>
  )
}
export function Help() {
  const config = useRemote<{ model: boolean }>('/config', 0),
    [fast, setFast] = useState(false)
  const [question, set] = useState(''),
    [result, setResult] = useState<{
      mode: string
      summary: string
      facts: { text: string; href: string }[]
    } | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  async function ask(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setResult(null)
    try {
      setResult(
        config.data?.model && !fast
          ? await (await import('./inference')).answer(question)
          : await send('/assistant', { question }),
      )
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <main id="main" className="wrap subpage narrow">
      <h1>Ask Encore</h1>
      <p>Find an event, plan your arrival, or look up a receipt.</p>
      <form onSubmit={ask} className="studio-panel form-stack">
        {config.data?.model && (
          <label>
            <input type="checkbox" checked={fast} onChange={(e) => setFast(e.target.checked)} /> Use
            instant search and lookup
          </label>
        )}
        <label>
          Your question
          <textarea
            value={question}
            maxLength={500}
            onChange={(e) => set(e.target.value)}
            required
            placeholder="Which wheelchair-accessible comedy events under ₹800 are happening this weekend?"
          />
        </label>
        <button className="btn primary" disabled={busy}>
          {busy ? 'Looking up your answer…' : 'Ask Encore'}
        </button>
      </form>
      {error && <ErrorNote>{error}</ErrorNote>}
      {result && (
        <section className="studio-panel" aria-live="polite">
          <small>{result.mode}</small>
          <h2>{result.summary}</h2>
          {result.facts.map((f) => (
            <p key={f.text}>
              <a className="text-link" href={f.href}>
                {f.text}
              </a>
            </p>
          ))}
        </section>
      )}
    </main>
  )
}
export function Notifications({ revision, book }: { revision: number; book: (e: Show) => void }) {
  const [error, setError] = useState('')
  const n = useRemote<
    {
      id: number
      eventId: string
      name: string
      available: number
      startsAt: string
      archived: number
      createdAt: string
    }[]
  >('/me/notifications', revision)
  return (
    <section className="studio-panel">
      <h2>Waitlist notifications</h2>
      {error && <ErrorNote>{error}</ErrorNote>}
      {n.error ? (
        <ErrorNote>{n.error}</ErrorNote>
      ) : n.data?.length ? (
        n.data.map((x) => {
          const upcoming = !x.archived && Date.parse(x.startsAt) > Date.now()
          return (
            <p key={x.id}>
              {x.name} · {dateLabel(x.createdAt)} ·{' '}
              {upcoming
                ? x.available + (x.available === 1 ? ' seat available' : ' seats available')
                : 'Booking closed'}{' '}
              {upcoming && x.available > 0 && (
                <button
                  className="text-link"
                  onClick={async () => {
                    try {
                      const fresh = await api<{ event: Show }>('/events/' + x.eventId + '/guide')
                      book(fresh.event)
                    } catch (e) {
                      setError(message(e))
                    }
                  }}
                >
                  Book available tickets
                </button>
              )}
            </p>
          )
        })
      ) : (
        <p>{n.loading ? 'Loading…' : 'No availability alerts yet.'}</p>
      )}
    </section>
  )
}
