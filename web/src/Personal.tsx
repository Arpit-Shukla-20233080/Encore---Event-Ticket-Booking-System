import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { AssistantAnswer } from '../../shared/assistant'
import type { Show } from './api'
import { api, send, message, dateLabel } from './api'
import { useRemote, ErrorNote } from './ui'
import type { Workspace } from './workspaces'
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
export function ProfilePage({
  demo,
  refresh,
  workspace = 'attendee',
}: {
  demo: boolean
  refresh: () => void
  workspace?: Workspace
}) {
  const studio = workspace === 'organizer'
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
            neighborhood: studio ? p.data?.neighborhood : f.get('neighborhood'),
            updates: studio ? Boolean(p.data?.updates) : f.has('updates'),
            categories: studio
              ? undefined
              : String(f.get('interests'))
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
      <h1>{studio ? 'Account settings' : 'Your profile'}</h1>
      {p.error ? (
        <ErrorNote>{p.error}</ErrorNote>
      ) : p.data ? (
        <div className="account-grid">
          <form className="studio-panel form-stack" onSubmit={save}>
            <h2>{studio ? 'Contact details' : 'Attendee details'}</h2>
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
                    location.hash = workspace + '/mailbox'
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
            )
              .filter(([k]) => !studio || k !== 'neighborhood')
              .map(([k, l]) => (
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
            {!studio && (
              <>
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
              </>
            )}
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
export function AccountFlow({
  page,
  back,
  prefix = '',
}: {
  page: string
  back: string
  prefix?: string
}) {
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
    <main id="main" className="wrap subpage narrow">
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
                <a className="text-link" href={'#' + prefix + m.purpose + '/' + m.token}>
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
        <a className="text-link" href={'#' + prefix + 'mailbox'}>
          Open development mailbox
        </a>
      )}
    </main>
  )
}
function AnswerDetails({ answer, workspace }: { answer: AssistantAnswer; workspace: Workspace }) {
  return (
    <section className="studio-panel" aria-live="polite">
      <small>{answer.mode}</small>
      {answer.model && <span className="answer-model"> · {answer.model}</span>}
      <h2>{answer.summary}</h2>
      {answer.nextEvent && (
        <p>
          Next available match
          <br />
          <a className="text-link" href={answer.nextEvent.href}>
            {answer.nextEvent.text}
          </a>
        </p>
      )}
      {!!answer.facts.length && (
        <ul className="assistant-results">
          {answer.facts.map((f) => (
            <li key={f.href + f.text}>
              <a href={f.href.startsWith('#organizer/') ? f.href : '#attendee/' + f.href.slice(1)}>
                {f.title ? (
                  <>
                    <strong>{f.title}</strong>
                    <span>{f.text.slice(f.title.length + 3)}</span>
                  </>
                ) : (
                  f.text
                )}
                {workspace === 'organizer' && !f.href.startsWith('#organizer/') && (
                  <span>Open in attendee view ↗</span>
                )}
                {workspace === 'attendee' && f.href.startsWith('#organizer/') && (
                  <span>Open in organizer studio ↗</span>
                )}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function NearbyAnswers({
  initial,
  question,
  workspace,
}: {
  initial: AssistantAnswer
  question: string
  workspace: Workspace
}) {
  const [answer, setAnswer] = useState(initial),
    [area, setArea] = useState(''),
    [notice, setNotice] = useState(''),
    [locating, setLocating] = useState(false)
  const revision = useRef(0)
  async function locate() {
    const id = ++revision.current
    setArea('')
    setAnswer(initial)
    setLocating(true)
    setNotice('Waiting for your location. You can also choose a neighborhood.')
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        if (!navigator.geolocation) {
          reject()
          return
        }
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          timeout: 8000,
          maximumAge: 60000,
        })
      }).catch(() => null)
      if (id !== revision.current) return
      if (!position) {
        setNotice('Location is unavailable. Choose a neighborhood or browse the Bengaluru results.')
        return
      }
      const { latitude, longitude } = position.coords
      const result = await send<AssistantAnswer>('/assistant', {
        question,
        inference: initial.model ? 'ollama' : undefined,
        location: { latitude, longitude },
      })
      if (id === revision.current) {
        setAnswer(result)
        setNotice('')
      }
    } catch (e) {
      if (id === revision.current) setNotice(message(e))
    } finally {
      if (id === revision.current) setLocating(false)
    }
  }
  useEffect(() => {
    void locate()
    return () => {
      revision.current++
    }
  }, [question, initial])
  async function choose(neighborhood: string) {
    const id = ++revision.current
    setArea(neighborhood)
    setLocating(false)
    setNotice('')
    setAnswer(initial)
    if (!neighborhood) return
    try {
      const result = await send<AssistantAnswer>('/assistant', {
        question,
        neighborhood,
        inference: initial.model ? 'ollama' : undefined,
      })
      if (id === revision.current) setAnswer(result)
    } catch (e) {
      if (id === revision.current) {
        setArea('')
        setNotice(message(e))
      }
    }
  }
  return (
    <>
      <div className="map-tools">
        <button className="btn outline" disabled={locating} onClick={locate}>
          Use my location
        </button>
        <label>
          Neighborhood
          <select value={area} onChange={(e) => choose(e.target.value)}>
            <option value="">All Bengaluru</option>
            {initial.neighborhoods?.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      {notice && <p role="status">{notice}</p>}
      <AnswerDetails answer={answer} workspace={workspace} />
    </>
  )
}

export function Help({ workspace = 'attendee' }: { workspace?: Workspace }) {
  const config = useRemote<{ model: boolean; ollama?: string; browserModel?: boolean }>(
      '/config',
      0,
    ),
    [fast, setFast] = useState(import.meta.env.MODE === 'pages')
  const [modelStatus, setModelStatus] = useState('')
  useEffect(() => {
    const update = (event: Event) => setModelStatus((event as CustomEvent<string>).detail)
    window.addEventListener('encore:model-status', update)
    return () => window.removeEventListener('encore:model-status', update)
  }, [])
  const [question, set] = useState(''),
    [result, setResult] = useState<AssistantAnswer | null>(null),
    [submitted, setSubmitted] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const planner = config.data?.ollama || (config.data?.browserModel ? 'Qwen2.5 3B' : undefined)
  async function ask(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setResult(null)
    setSubmitted(question)
    setModelStatus('')
    try {
      setResult(
        planner && !fast
          ? await send('/assistant', { question, inference: 'ollama' })
          : config.data?.model && !fast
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
      <p>
        {workspace === 'organizer'
          ? 'Ask about sales, refunds, and the events in your workspace.'
          : 'Find an event, plan your arrival, or look up a receipt.'}
      </p>
      <form onSubmit={ask} className="studio-panel form-stack">
        {config.data?.model && (
          <label>
            <input type="checkbox" checked={fast} onChange={(e) => setFast(e.target.checked)} /> Use
            instant search and lookup
            {config.data.browserModel && (
              <small>Uncheck to run Qwen on this device. The first use downloads about 2 GB.</small>
            )}
          </label>
        )}
        <label>
          Your question
          <textarea
            value={question}
            maxLength={500}
            onChange={(e) => set(e.target.value)}
            required
            placeholder={
              workspace === 'organizer'
                ? 'Why were net sales lower this week?'
                : 'Which wheelchair-accessible comedy events under ₹800 are happening this weekend?'
            }
          />
        </label>
        <button className="btn primary" disabled={busy || config.loading}>
          {busy
            ? planner && !fast
              ? 'Searching with ' + planner + '…'
              : 'Looking up your answer…'
            : 'Ask Encore'}
        </button>
      </form>
      {error && <ErrorNote>{error}</ErrorNote>}
      {modelStatus && (busy || result?.mode === 'Search and lookup') && (
        <p role="status">{modelStatus}</p>
      )}
      {result &&
        (result.neighborhoods && result.facts.length ? (
          <NearbyAnswers initial={result} question={submitted} workspace={workspace} />
        ) : (
          <AnswerDetails answer={result} workspace={workspace} />
        ))}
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
