import { LayoutDashboard, CalendarDays, Users, MapPin, Tag, PanelLeft } from 'lucide-react'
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
  ['reports', 'Sales reports', LayoutDashboard],
  ['drafts', 'Event drafts', CalendarDays],
  ['team', 'Organization and team', Users],
  ['events', 'Event inventory', CalendarDays],
  ['guests', 'Guest list', Users],
  ['venues', 'Venues', MapPin],
  ['promotions', 'Promotions', Tag],
] as const
export default function Studio({
  user,
  page,
  ...props
}: StudioProps & { page: string; user: User }) {
  const tab = user.workspaceRole === 'staff' ? 'guests' : page.split('/')[1] || 'overview'
  return (
    <main id="main" className="wrap studio">
      <aside className="studio-sidebar">
        <div className="studio-brand">
          <PanelLeft size={20} />
          <strong>Encore Studio</strong>
        </div>
        <nav aria-label="Organizer workspace">
          {sections
            .filter(
              ([id]) =>
                (user.workspaceRole !== 'staff' || id === 'guests') &&
                (id !== 'team' || user.workspaceRole === 'owner'),
            )
            .map(([id, name, Icon]) => (
              <a
                key={id}
                href={id === 'overview' ? '#organizer' : '#organizer/' + id}
                aria-current={id === tab ? 'page' : undefined}
              >
                <Icon size={17} />
                {name}
              </a>
            ))}
        </nav>
      </aside>
      <div className="studio-content">
        {tab === 'reports' ? (
          <Reports {...props} />
        ) : tab === 'drafts' ? (
          <Drafts {...props} />
        ) : tab === 'team' && user.workspaceRole === 'owner' ? (
          <Team {...props} />
        ) : tab === 'events' ? (
          <Inventory {...props} />
        ) : tab === 'guests' ? (
          <Guests {...props} eventId={page.split('/')[2] ?? ''} />
        ) : tab === 'venues' ? (
          <Venues {...props} />
        ) : tab === 'promotions' ? (
          <Promotions {...props} />
        ) : user.role === 'admin' ? (
          <Summary {...props} />
        ) : (
          <Reports {...props} overview />
        )}
      </div>
    </main>
  )
}
