import { LayoutDashboard, CalendarDays, Users, MapPin, Tag, PanelLeft } from 'lucide-react'
import Inventory from './Organizer'
import type { StudioProps } from './studio/layout'
import Summary from './studio/Summary'
import Guests from './studio/Guests'
import Venues from './studio/Venues'
import Promotions from './studio/Promotions'

const sections = [
  ['overview', 'Overview', LayoutDashboard],
  ['events', 'Event inventory', CalendarDays],
  ['guests', 'Guest list', Users],
  ['venues', 'Venues', MapPin],
  ['promotions', 'Promotions', Tag],
] as const
export default function Studio({ page, ...props }: StudioProps & { page: string }) {
  const tab = page.split('/')[1] || 'overview'
  return (
    <main id="main" className="wrap studio">
      <aside className="studio-sidebar">
        <div className="studio-brand">
          <PanelLeft size={20} />
          <strong>Encore Studio</strong>
        </div>
        <nav aria-label="Organizer workspace">
          {sections.map(([id, name, Icon]) => (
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
        {tab === 'events' ? (
          <Inventory {...props} />
        ) : tab === 'guests' ? (
          <Guests {...props} eventId={page.split('/')[2] ?? ''} />
        ) : tab === 'venues' ? (
          <Venues {...props} />
        ) : tab === 'promotions' ? (
          <Promotions {...props} />
        ) : (
          <Summary {...props} />
        )}
      </div>
    </main>
  )
}
