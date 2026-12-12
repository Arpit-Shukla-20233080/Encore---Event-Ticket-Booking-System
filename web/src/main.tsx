import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ChevronDown,
  Compass,
  LogOut,
  MapPin,
  SlidersHorizontal,
  Sparkles,
  Ticket,
} from 'lucide-react'
import { api, ApiError, message, type Show, type User } from './api'
import { AccountFlow, ProfilePage, Help, Notifications } from './Personal'
import { VenuePage } from './Map'
import EventPage from './EventPage'
import Auth from './Auth'
import Discover from './Discover'
import Bookings from './Bookings'
import { Checkout, readPending } from './Checkout'
import Studio from './Studio'
import Library from './Library'
import { Brand, Retry, useRemote } from './ui'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-600.css'
import '@fontsource/dm-sans/latin-700.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800.css'
import './style.css'
import './platform.css'
import './extension.css'

function Dashboard({
  user,
  logout,
  demo,
  updateUser,
}: {
  user: User
  logout: () => void
  demo: boolean
  updateUser: (u: User) => void
}) {
  const [revision, setRevision] = useState(0),
    [page, setPage] = useState(location.hash.slice(1) || 'discover')
  const [selected, setSelected] = useState<Show | null>(() => readPending(user.id)?.event ?? null),
    [menu, setMenu] = useState(false),
    [signoutError, setSignoutError] = useState('')
  const menuRef = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(Date.now)
  const catalog = useRemote<Show[]>('/events', revision)
  function refresh() {
    setRevision((r) => r + 1)
  }
  useEffect(() => {
    const route = () => {
      setPage(location.hash.slice(1) || 'discover')
      setSelected(null)
      setMenu(false)
      refresh()
      window.scrollTo(0, 0)
    }
    const focus = () => {
      setNow(Date.now())
      refresh()
    }
    window.addEventListener('hashchange', route)
    window.addEventListener('focus', focus)
    const tick = setInterval(() => {
      if (!location.hash.startsWith('#organizer')) setNow(Date.now())
    }, 1000)
    return () => {
      clearInterval(tick)
      window.removeEventListener('hashchange', route)
      window.removeEventListener('focus', focus)
    }
  }, [])
  useEffect(() => {
    if (!menu) return
    function dismiss(e: PointerEvent) {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMenu(false)
        menuRef.current?.querySelector('button')?.focus()
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [menu])
  const active = page.startsWith('bookings')
    ? 'bookings'
    : page === 'foryou'
      ? 'foryou'
      : (page === 'organizer' || page.startsWith('organizer/')) &&
          (user.role === 'admin' || !!user.workspaceRole)
        ? 'organizer'
        : ['profile', 'help', 'notifications', 'venue', 'event'].includes(page.split('/')[0])
          ? page.split('/')[0]
          : 'discover'
  const initials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase()
  const nav = [
    { id: 'discover', name: 'Discover', Icon: Compass },
    { id: 'foryou', name: 'For you', Icon: Sparkles },
    { id: 'bookings', name: 'My bookings', Icon: Ticket },
    { id: 'help', name: 'Ask Encore', Icon: Sparkles },
    ...(user.role === 'admin' || user.workspaceRole
      ? [{ id: 'organizer', name: 'Organizer', Icon: SlidersHorizontal }]
      : []),
  ]
  async function signOut() {
    try {
      await api('/auth/logout', { method: 'POST' })
      logout()
    } catch (e) {
      setSignoutError(message(e))
    }
  }
  return (
    <>
      <a
        className="skip-link"
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          const main = document.querySelector('main')
          main?.setAttribute('tabindex', '-1')
          main?.focus()
        }}
      >
        Skip to content
      </a>
      <header className="masthead">
        <div className="wrap mast-inner">
          <a href="#discover" className="brand-link" aria-label="Encore home">
            <Brand />
          </a>
          <nav className="main-nav" aria-label="Main navigation">
            {nav.map(({ id, name, Icon }) => (
              <a key={id} href={'#' + id} aria-current={active === id ? 'page' : undefined}>
                <Icon size={16} />
                {name}
              </a>
            ))}
          </nav>
          <div className="header-right">
            <span className="location">
              <MapPin size={15} />
              Bengaluru, IN
            </span>
            <div className="account" ref={menuRef}>
              <button
                className="account-trigger"
                aria-label={'Account menu, ' + initials}
                aria-expanded={menu}
                onClick={() => setMenu(!menu)}
              >
                <span>{initials}</span>
                <ChevronDown size={13} />
              </button>
              {menu && (
                <div className="account-popup">
                  <strong>{user.name}</strong>
                  <small>{user.email}</small>
                  <a href="#profile">Edit profile</a>
                  <a href="#notifications">Waitlist notifications</a>
                  <button onClick={signOut}>
                    <LogOut size={15} />
                    Sign out
                  </button>
                  {signoutError && <p role="alert">{signoutError}</p>}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>
      {active === 'profile' ? (
        <ProfilePage
          demo={demo}
          refresh={() => {
            void api<{ user: User }>('/auth/me').then((v) => updateUser(v.user))
            refresh()
          }}
        />
      ) : active === 'help' ? (
        <Help />
      ) : active === 'venue' ? (
        <VenuePage name={decodeURIComponent(page.slice(6))} />
      ) : active === 'notifications' ? (
        <main id="main" className="wrap subpage">
          <Notifications revision={revision} book={setSelected} />
        </main>
      ) : active === 'event' ? (
        <EventPage key={page} id={page.slice(6)} book={setSelected} revision={revision} />
      ) : active === 'bookings' ? (
        <Bookings
          receiptId={page.split('/')[1]}
          revision={revision}
          refresh={refresh}
          now={now}
          discover={() => (location.hash = 'discover')}
        />
      ) : active === 'organizer' ? (
        <Studio user={user} refresh={refresh} revision={revision} page={page} />
      ) : catalog.error ? (
        <main id="main" className="wrap subpage">
          <Retry error={catalog.error} retry={refresh} />
        </main>
      ) : catalog.data && active === 'foryou' ? (
        <Library
          catalog={catalog.data}
          revision={revision}
          refresh={refresh}
          book={setSelected}
          now={now}
        />
      ) : catalog.data ? (
        <Discover
          catalog={catalog.data}
          revision={revision}
          retry={refresh}
          book={setSelected}
          now={now}
        />
      ) : (
        <main id="main" className="wrap loading">
          Opening the lineup…
        </main>
      )}
      <footer className="wrap site-footer">
        <Brand />
        <span>Live events in Bengaluru</span>
      </footer>
      {selected && (
        <Checkout
          userId={user.id}
          event={
            catalog.data?.find((e) => e.id === selected.id && e.version >= selected.version) ??
            selected
          }
          now={now}
          refresh={refresh}
          close={() => setSelected(null)}
          viewBookings={() => {
            setSelected(null)
            location.hash = 'bookings'
          }}
        />
      )}
    </>
  )
}

function App() {
  const [route, setRoute] = useState(location.hash.slice(1))
  useEffect(() => {
    const change = () => setRoute(location.hash.slice(1))
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  const [user, setUser] = useState<User | null>(null),
    [demo, setDemo] = useState(false),
    [loading, setLoading] = useState(true)
  const [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    async function init() {
      try {
        const [config, session] = await Promise.all([
          api<{ demo: boolean }>('/config'),
          api<{ user: User }>('/auth/me').catch((e) => {
            if (e instanceof ApiError && e.status === 401) return null
            throw e
          }),
        ])
        if (active) {
          setDemo(config.demo)
          setUser(session?.user ?? null)
        }
      } catch (e) {
        if (active) setError(message(e))
      } finally {
        if (active) setLoading(false)
      }
    }
    void init()
    const expired = () => {
      setNotice('Your session has expired. Sign in to continue.')
      setUser(null)
    }
    window.addEventListener('encore:expired', expired)
    return () => {
      active = false
      window.removeEventListener('encore:expired', expired)
    }
  }, [attempt])
  if (loading)
    return (
      <main className="wrap loading" role="status">
        Opening Encore…
      </main>
    )
  if (error)
    return (
      <main className="wrap subpage">
        <Retry
          error={error}
          retry={() => {
            setError('')
            setLoading(true)
            setAttempt((a) => a + 1)
          }}
        />
      </main>
    )
  if (demo && /^(mailbox|recover|reset|verify)(\/|$)/.test(route))
    return <AccountFlow key={route} page={route} back={user ? '#profile' : '#discover'} />
  if (!user)
    return (
      <Auth
        demo={demo}
        notice={notice}
        onAuth={(u) => {
          setNotice('')
          setUser(u)
        }}
      />
    )
  return (
    <Dashboard
      user={user}
      demo={demo}
      updateUser={setUser}
      logout={() => {
        setUser(null)
        setNotice('')
        location.hash = 'discover'
      }}
    />
  )
}
createRoot(document.getElementById('root')!).render(<App />)
