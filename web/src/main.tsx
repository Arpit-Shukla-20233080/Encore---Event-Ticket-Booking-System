import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { Compass, MapPin, Sparkles, Ticket, MessageCircle } from 'lucide-react'
import WorkspaceAccount, { RestrictedPage } from './WorkspaceAccount'
import { workspaceRoute, accountFlow } from './workspaces'
import { api, ApiError, message, type Show, type User } from './api'
import { pagesChanges } from './pagesChanges'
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
import './workspaces.css'

const attendeeNavigation = [
  { id: 'discover', name: 'Discover', Icon: Compass },
  { id: 'foryou', name: 'For you', Icon: Sparkles },
  { id: 'bookings', name: 'My bookings', Icon: Ticket },
  { id: 'help', name: 'Ask Encore', Icon: MessageCircle },
]
function Dashboard({
  user,
  logout,
  demo,
  updateUser,
  route,
}: {
  user: User
  logout: () => void
  demo: boolean
  updateUser: (u: User) => void
  route: string
}) {
  const { workspace, page } = workspaceRoute(user, route)
  const [revision, setRevision] = useState(0)
  function refresh() {
    setRevision((r) => r + 1)
  }
  function refreshIdentity() {
    void api<{ user: User }>('/auth/me')
      .then((data) => updateUser(data.user))
      .catch(() => {})
    refresh()
  }
  useEffect(() => {
    window.addEventListener('focus', refresh)
    pagesChanges?.addEventListener('message', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      pagesChanges?.removeEventListener('message', refresh)
    }
  }, [])
  useEffect(() => {
    window.scrollTo(0, 0)
    document.title = workspace === 'organizer' ? 'Organizer Studio · Encore' : 'Attendee · Encore'
  }, [workspace, page])
  let utility: ReactNode
  if (page === 'profile')
    utility = <ProfilePage workspace={workspace} demo={demo} refresh={refreshIdentity} />
  else if (page === 'help') utility = <Help workspace={workspace} />
  else if (demo && accountFlow(page))
    utility = (
      <AccountFlow
        key={page}
        page={page}
        back={'#' + workspace + '/profile'}
        prefix={workspace + '/'}
      />
    )
  const account = (
    <WorkspaceAccount
      key={workspace + '/' + page}
      user={user}
      workspace={workspace}
      logout={logout}
    />
  )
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
      {workspace === 'organizer' ? (
        <Studio
          user={user}
          page={page}
          revision={revision}
          refresh={page === 'team' ? refreshIdentity : refresh}
          account={account}
        >
          {utility}
        </Studio>
      ) : (
        <Attendee user={user} page={page} revision={revision} refresh={refresh} account={account}>
          {utility}
        </Attendee>
      )}
    </>
  )
}
function Attendee({
  user,
  page,
  revision,
  refresh,
  account,
  children,
}: {
  user: User
  page: string
  revision: number
  refresh: () => void
  account: ReactNode
  children: ReactNode
}) {
  const active = page.split('/')[0]
  const catalog = useRemote<Show[]>('/events', revision)
  const [now, setNow] = useState(Date.now)
  const [selected, setSelected] = useState<Show | null>(() => readPending(user.id)?.event ?? null)
  const previous = useRef(page)
  useEffect(() => {
    if (previous.current !== page) {
      previous.current = page
      setSelected(null)
      refresh()
    }
  }, [page])
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [])
  return (
    <>
      <header className="masthead">
        <div className="wrap mast-inner">
          <a
            href="#attendee/discover"
            className="brand-link attendee-brand"
            aria-label="Encore attendee home"
          >
            <Brand />
            <span className="attendee-label">Attendee</span>
          </a>
          <nav className="main-nav" aria-label="Attendee navigation">
            {attendeeNavigation.map(({ id, name, Icon }) => (
              <a
                key={id}
                href={'#attendee/' + id}
                aria-current={active === id ? 'page' : undefined}
              >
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
            {account}
          </div>
        </div>
      </header>
      {children ||
        (active === 'restricted' ? (
          <RestrictedPage home="attendee/discover" label="Back to Discover" />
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
        ))}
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
  const sessionChanges = useRef<BroadcastChannel | null>(null)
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
    if (typeof BroadcastChannel === 'undefined') return
    const channel = new BroadcastChannel('encore-account')
    sessionChanges.current = channel
    channel.onmessage = () => {
      history.replaceState(null, '', location.pathname + location.search)
      setRoute('')
      setNotice('')
      setError('')
      setLoading(true)
      setAttempt((n) => n + 1)
    }
    return () => {
      channel.close()
      sessionChanges.current = null
    }
  }, [])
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
  useEffect(() => {
    if (!user || location.hash.slice(1) !== route) return
    const canonical = workspaceRoute(user, route).hash
    if (route !== canonical) {
      history.replaceState(null, '', '#' + canonical)
      setRoute(canonical)
    }
  }, [user, route])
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
  const publicPage = route.replace(/^(attendee|organizer)\//, '')
  if (!user && demo && accountFlow(publicPage))
    return (
      <AccountFlow
        key={route}
        page={publicPage}
        back={route.startsWith('organizer/') ? '#organizer' : '#'}
        prefix={route.startsWith('organizer/') ? 'organizer/' : ''}
      />
    )
  if (!user)
    return (
      <Auth
        key={route.startsWith('organizer') ? 'studio' : 'attendee'}
        studio={route === 'organizer' || route.startsWith('organizer/')}
        demo={demo}
        notice={notice}
        onAuth={(u, demoEntry) => {
          sessionChanges.current?.postMessage('changed')
          const destination = location.hash.slice(1)
          const target = workspaceRoute(
            u,
            (demoEntry && destination === route) || destination === 'discover' ? '' : destination,
          ).hash
          history.replaceState(null, '', '#' + target)
          setRoute(target)
          setNotice('')
          setUser(u)
        }}
      />
    )
  return (
    <Dashboard
      key={user.id}
      route={route}
      user={user}
      demo={demo}
      updateUser={setUser}
      logout={() => {
        sessionChanges.current?.postMessage('changed')
        const entry = workspaceRoute(user, route).workspace === 'organizer' ? 'organizer' : ''
        setUser(null)
        setNotice('')
        history.replaceState(
          null,
          '',
          location.pathname + location.search + (entry ? '#' + entry : ''),
        )
        setRoute(entry)
      }}
    />
  )
}
createRoot(document.getElementById('root')!).render(<App />)
