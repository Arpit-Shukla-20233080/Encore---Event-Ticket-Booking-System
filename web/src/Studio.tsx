import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  LayoutDashboard,
  CalendarDays,
  Users,
  MapPin,
  Tag,
  PanelLeft,
  ChartNoAxesCombined,
  FilePenLine,
  ScanLine,
  MessageCircle,
  Building2,
  ChevronDown,
} from 'lucide-react'
import { Brand } from './ui'
import { RestrictedPage } from './WorkspaceAccount'
import { studioHome } from './workspaces'
import type { User } from '../../shared/contracts'
import Reports from './studio/Reports'
import { Team, Drafts } from './studio/Organization'
import Inventory from './Organizer'
import type { StudioProps } from './studio/layout'
import Summary from './studio/Summary'
import Guests from './studio/Guests'
import Venues from './studio/Venues'
import Promotions from './studio/Promotions'

const sections = [
  ['overview', 'Overview', LayoutDashboard],
  ['reports', 'Sales reports', ChartNoAxesCombined],
  ['events', 'Event inventory', CalendarDays],
  ['drafts', 'Event drafts', FilePenLine],
  ['guests', 'Guest list', ScanLine],
  ['venues', 'Venues', MapPin],
  ['promotions', 'Promotions', Tag],
  ['team', 'Organization and team', Users],
  ['help', 'Ask Encore', MessageCircle],
] as const

export default function Studio({
  user,
  page,
  account,
  children,
  ...props
}: StudioProps & { user: User; page: string; account: ReactNode; children: ReactNode }) {
  const tab = page.split('/')[0]
  const home = studioHome(user)
  const role =
    user.role === 'admin'
      ? 'Platform admin'
      : user.workspaceRole === 'owner'
        ? 'Owner'
        : 'Door staff'
  const allowed = sections.filter(
    ([id]) =>
      (user.workspaceRole !== 'staff' || id === 'guests') &&
      (id !== 'team' || user.workspaceRole === 'owner'),
  )
  const section = allowed.find(([id]) => id === tab)
  const [navOpen, setNavOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    setNavOpen(false)
  }, [page])
  return (
    <div className="organizer-app">
      <header className="operations-header">
        <a className="studio-home" href={'#' + home} aria-label="Encore Organizer Studio home">
          <Brand />
          <span>Organizer Studio</span>
        </a>
        <div className="studio-identity">
          <Building2 size={17} />
          <strong>{user.orgName || 'All organizations'}</strong>
          <span className="studio-role">{role}</span>
        </div>
        {account}
      </header>
      <div className="operations-layout">
        <aside
          className="operations-rail"
          onKeyDown={(e) => {
            if (e.key === 'Escape' && navOpen) {
              setNavOpen(false)
              toggle.current?.focus()
            }
          }}
        >
          <button
            ref={toggle}
            className="studio-nav-toggle"
            aria-expanded={navOpen}
            aria-controls="studio-sections"
            onClick={() => setNavOpen(!navOpen)}
          >
            <PanelLeft size={17} />
            Workspace menu <ChevronDown size={14} />
          </button>
          <nav
            id="studio-sections"
            aria-label="Organizer workspace"
            className={navOpen ? 'expanded' : ''}
          >
            {allowed.map(([id, name, Icon]) => (
              <a
                key={id}
                href={id === 'overview' ? '#organizer' : '#organizer/' + id}
                aria-current={id === tab ? 'page' : undefined}
                onClick={() => setNavOpen(false)}
              >
                <Icon size={17} />
                {name}
              </a>
            ))}
          </nav>
        </aside>
        <div className="studio-content">
          {children && (tab !== 'help' || section) ? (
            children
          ) : !section ? (
            <RestrictedPage home={home} label="Back to workspace" />
          ) : (
            <main id="main">
              {tab === 'reports' ? (
                <Reports {...props} />
              ) : tab === 'drafts' ? (
                <Drafts {...props} />
              ) : tab === 'team' && user.workspaceRole === 'owner' ? (
                <Team {...props} />
              ) : tab === 'events' ? (
                <Inventory {...props} />
              ) : tab === 'guests' ? (
                <Guests {...props} eventId={page.split('/')[1] ?? ''} />
              ) : tab === 'venues' ? (
                <Venues {...props} />
              ) : tab === 'promotions' ? (
                <Promotions {...props} />
              ) : user.role === 'admin' ? (
                <Summary {...props} />
              ) : (
                <Reports {...props} overview />
              )}
            </main>
          )}
        </div>
      </div>
    </div>
  )
}
