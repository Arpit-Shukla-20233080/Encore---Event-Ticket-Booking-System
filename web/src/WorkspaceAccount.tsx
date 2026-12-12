import { useEffect, useRef, useState } from 'react'
import { ArrowLeftRight, ChevronDown, LogOut } from 'lucide-react'
import { api, message, type User } from './api'
import { hasStudio, studioHome, type Workspace } from './workspaces'

export default function WorkspaceAccount({
  user,
  workspace,
  logout,
}: {
  user: User
  workspace: Workspace
  logout: () => void
}) {
  const [open, setOpen] = useState(false),
    [error, setError] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    function dismiss(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false)
        ref.current?.querySelector('button')?.focus()
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  const studio = workspace === 'organizer'
  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase()
  async function signOut() {
    try {
      await api('/auth/logout', { method: 'POST' })
      logout()
    } catch (e) {
      setError(message(e))
    }
  }
  return (
    <div className="account" ref={ref}>
      <button
        className="account-trigger"
        aria-label={'Account menu, ' + initials + ', ' + user.name}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span>{initials}</span>
        <ChevronDown size={14} />
      </button>
      {open && (
        <div
          className="account-popup"
          onClick={(e) => {
            if ((e.target as Element).closest('a')) setOpen(false)
          }}
        >
          <strong>{user.name}</strong>
          <small>{user.email}</small>
          <a href={'#' + workspace + '/profile'}>{studio ? 'Account settings' : 'Edit profile'}</a>
          {!studio && <a href="#attendee/notifications">Waitlist notifications</a>}
          {hasStudio(user) && (
            <a
              className="workspace-switch"
              href={studio ? '#attendee/discover' : '#' + studioHome(user)}
            >
              <ArrowLeftRight size={15} />
              {studio ? 'Switch to attendee view' : 'Switch to organizer studio'}
            </a>
          )}
          <button onClick={signOut}>
            <LogOut size={15} />
            Sign out
          </button>
          {error && <p role="alert">{error}</p>}
        </div>
      )}
    </div>
  )
}

export function RestrictedPage({ home, label }: { home: string; label: string }) {
  return (
    <main id="main" className="wrap subpage">
      <h1>Workspace access required</h1>
      <p>Your account does not have access to this organizer page.</p>
      <a href={'#' + home} className="btn outline">
        {label}
      </a>
    </main>
  )
}
