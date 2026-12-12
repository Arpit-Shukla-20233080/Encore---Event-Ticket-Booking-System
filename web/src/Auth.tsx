import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, ArrowUpRight, Eye, EyeOff, MapPin, Ticket } from 'lucide-react'
import { send, message, type User } from './api'
import { Brand, ErrorNote } from './ui'

export default function Auth({
  onAuth,
  demo,
  notice,
  studio,
}: {
  onAuth: (u: User, demoEntry: boolean) => void
  demo: boolean
  notice: string
  studio: boolean
}) {
  const [register, setRegister] = useState(false),
    [visible, setVisible] = useState(false)
  const [error, setError] = useState(''),
    [busy, setBusy] = useState('')
  useEffect(() => {
    document.title = studio ? 'Organizer sign-in · Encore' : 'Encore · Sign in'
  }, [studio])
  async function submit(data: Record<string, string>, mode: string) {
    setError('')
    setBusy(mode)
    try {
      const result = await send<{ user: User }>(
        '/auth/' + (mode === 'register' ? 'register' : 'login'),
        data,
      )
      onAuth(result.user, mode !== 'login' && mode !== 'register')
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy('')
    }
  }
  function form(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    void submit(
      Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>,
      register ? 'register' : 'login',
    )
  }
  function enter(role: string) {
    void submit({ email: role + '@encore.test', password: 'EncoreLocal2026!' }, role)
  }
  return (
    <div className={studio ? 'auth-shell organizer-app studio-login' : 'auth-shell'}>
      <header className="auth-header wrap">
        <Brand />
        {studio ? (
          <strong>Organizer Studio</strong>
        ) : (
          <span className="location">
            <MapPin size={15} />
            Bengaluru, IN
          </span>
        )}
      </header>
      <main className="auth-layout wrap">
        {!studio && (
          <section className="auth-art">
            <div className="art-top">
              <span className="on-air" /> LIVE IN BENGALURU
            </div>
            <div className="auth-art-text">
              <p className="overline">THE ENCORE EVENT GUIDE</p>
              <h1>
                GOOD NIGHTS
                <br />
                START HERE<span>.</span>
              </h1>
              <p>Find your next gig, front-row seat, or finish line.</p>
            </div>
            <div className="art-foot">
              <span>
                <Ticket size={17} />
                BENGALURU EDITION
              </span>
              <div className="barcode light" aria-hidden="true" />
            </div>
          </section>
        )}
        <div className="auth-form">
          {import.meta.env.MODE === 'pages' ? (
            <>
              <h2>Try Encore</h2>
              <p>
                Choose a demo role. Bookings and changes are saved in this browser. All payments are
                simulated.
              </p>
              {(error || notice) && <ErrorNote>{error || notice}</ErrorNote>}
            </>
          ) : (
            <>
              {!studio && (
                <span className="section-kicker">
                  <i />
                  {register ? 'MEMBERSHIP' : 'BOX OFFICE'}
                </span>
              )}
              {studio ? (
                <h1>Sign in to Organizer Studio</h1>
              ) : (
                <h2>{register ? 'Create an account' : 'Welcome back.'}</h2>
              )}
              <p>
                {register
                  ? 'Your tickets and bookings, all in one place.'
                  : studio
                    ? 'Use your work account to open your organization’s workspace.'
                    : 'Sign in to discover events and manage your tickets.'}
              </p>
              <form onSubmit={form} key={String(register)}>
                {register && (
                  <label>
                    Full name
                    <input name="name" autoComplete="name" maxLength={80} required />
                  </label>
                )}
                <label>
                  Email address
                  <input
                    name="email"
                    type="email"
                    placeholder="you@example.com"
                    autoComplete="email"
                    maxLength={254}
                    required
                  />
                </label>
                <label>
                  Password
                  <div className="password">
                    <input
                      name="password"
                      type={visible ? 'text' : 'password'}
                      placeholder={register ? 'At least 10 characters' : 'Enter your password'}
                      autoComplete={register ? 'new-password' : 'current-password'}
                      minLength={register ? 10 : 1}
                      maxLength={128}
                      required
                    />
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={visible ? 'Hide password' : 'Show password'}
                      onClick={() => setVisible(!visible)}
                    >
                      {visible ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </label>
                {(error || notice) && <ErrorNote>{error || notice}</ErrorNote>}
                <button className="btn primary" disabled={!!busy}>
                  {busy === 'login' || busy === 'register'
                    ? 'Please wait…'
                    : register
                      ? 'Create account'
                      : 'Sign in'}
                  <ArrowRight size={17} />
                </button>
              </form>
              {!studio && (
                <p className="auth-switch">
                  {register ? 'Already have an account?' : 'New to Encore?'}{' '}
                  <button
                    disabled={!!busy}
                    onClick={() => {
                      setRegister(!register)
                      setError('')
                    }}
                  >
                    {register ? 'Sign in' : 'Create an account'}
                  </button>
                </p>
              )}
              <a
                className="entry-switch text-link"
                href={studio ? '#attendee/discover' : '#organizer'}
              >
                {studio ? 'Attendee sign-in' : 'Organizer sign-in'} <ArrowUpRight size={14} />
              </a>
              {demo && (
                <a className="text-link" href={studio ? '#organizer/recover' : '#recover'}>
                  Recover account
                </a>
              )}
            </>
          )}
          {demo && (
            <div className="demo-panel">
              <span className="overline">
                {import.meta.env.MODE === 'pages' ? 'DEMO WORKSPACES' : 'EXPLORE A LOCAL DEMO'}
              </span>
              <div>
                {!studio && (
                  <button
                    disabled={!!busy}
                    onClick={() => enter('guest')}
                    aria-label="Explore attendee demo"
                  >
                    Attendee <ArrowUpRight size={16} />
                  </button>
                )}
                <button
                  disabled={!!busy}
                  onClick={() => enter('owner')}
                  aria-label="Explore organizer demo"
                >
                  Organizer <ArrowUpRight size={16} />
                </button>
              </div>
              <label className="demo-role">
                Organization workspace{' '}
                <select disabled={!!busy} value="" onChange={(e) => enter(e.target.value)}>
                  <option value="">Select demo role</option>
                  <option value="owner">District Stage · Owner</option>
                  <option value="second">City Commons · Owner</option>
                  <option value="staff">District Stage · Door staff</option>
                  <option value="admin">All organizations · Platform admin</option>
                </select>
              </label>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
