import { Header, type StudioProps as Common } from './layout'
import { useState } from 'react'
import {
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  DoorOpen,
  MapPin,
  Tag,
  Ticket,
  Wallet,
} from 'lucide-react'
import type { Overview } from '../../../shared/contracts'
import { currency, dateLabel } from '../api'
import { Retry, useRemote } from '../ui'

export default function Summary({ revision, refresh }: Common) {
  const [period, setPeriod] = useState('current')
  const { data, error } = useRemote<Overview>('/admin/overview?period=' + period, revision)
  if (error) return <Retry error={error} retry={refresh} />
  if (!data) return <p className="loading">Loading sales…</p>
  const peak = Math.max(...data.days.map((d) => d.value), 1)
  return (
    <>
      <Header
        title="Sales overview"
        subtitle="Your box office at a glance."
        action={
          <a className="btn outline" href="#organizer/events">
            Manage events <ArrowUpRight size={15} />
          </a>
        }
      />
      <div className="metrics">
        {(
          [
            [Wallet, 'Booked value', currency(data.bookedValue)],
            [Ticket, 'Confirmed tickets', data.confirmedTickets],
            [CalendarDays, 'Upcoming events', data.upcoming],
            [DoorOpen, 'Guests admitted', data.admittedTickets],
          ] as const
        ).map(([Icon, label, value]) => (
          <div key={label}>
            <Icon size={18} />
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="studio-panels">
        <section className="studio-panel">
          <div className="panel-title">
            <h2>Booking activity</h2>
            <select
              aria-label="Activity period"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            >
              <option value="current">Last 7 days · IST</option>
              <option value="previous">Previous 7 days · IST</option>
            </select>
          </div>
          <div className="bar-chart" aria-label="Daily value of confirmed bookings">
            {data.days.map((d) => (
              <div className="chart-column" key={d.day}>
                <strong>{currency(d.value)}</strong>
                <div className="bar-track">
                  <div className="chart-bar" style={{ height: (100 * d.value) / peak + '%' }} />
                </div>
                <small>{dateLabel(d.day + 'T12:00:00Z', { weekday: 'short' })}</small>
              </div>
            ))}
          </div>
          <details>
            <summary>Daily values table</summary>
            <table>
              <thead>
                <tr>
                  <th>Day (IST)</th>
                  <th>Booked value</th>
                </tr>
              </thead>
              <tbody>
                {data.days.map((d) => (
                  <tr key={d.day}>
                    <td>{d.day}</td>
                    <td>{currency(d.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </section>
        <section className="studio-panel quick">
          <h2>Box office tools</h2>
          {(
            [
              ['guests', 'Guest check-in', 'Find bookings and admit a party', DoorOpen],
              ['promotions', 'Offer manager', 'Publish codes and track redemptions', Tag],
              ['venues', 'Venue directory', 'Update arrival and access details', MapPin],
            ] as const
          ).map(([id, label, sub, Icon]) => (
            <a key={id} href={'#organizer/' + id}>
              <Icon size={17} />
              <span>
                {label}
                <small>{sub}</small>
              </span>
              <ChevronRight size={14} />
            </a>
          ))}
        </section>
      </div>
      <section className="studio-panel">
        <div className="panel-title">
          <h2>Event performance</h2>
          <span>Upcoming inventory</span>
        </div>
        <div className="table-wrap">
          <table>
            <caption className="sr-only">Event performance</caption>
            <thead>
              <tr>
                {['Event', 'Tickets sold', 'Sell-through', 'Booked value'].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.performance.map((e) => {
                const pct =
                  e.available + e.sold ? Math.round((100 * e.sold) / (e.available + e.sold)) : 0
                return (
                  <tr key={e.id}>
                    <td>
                      <a
                        className="performance-link"
                        href={'#organizer/guests/' + e.id}
                        aria-label={'Guest list for ' + e.name}
                      >
                        <strong>{e.name}</strong>
                        <ArrowUpRight size={13} />
                      </a>
                    </td>
                    <td>{e.sold}</td>
                    <td>
                      <div className="sell-through">
                        <meter
                          min="0"
                          max="100"
                          value={pct}
                          aria-label={'Sell-through for ' + e.name}
                        />
                        {pct}%
                      </div>
                    </td>
                    <td>{currency(e.value)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {!data.performance.length && (
          <p className="fine-print">Add an upcoming event to start tracking sales.</p>
        )}
      </section>
    </>
  )
}
