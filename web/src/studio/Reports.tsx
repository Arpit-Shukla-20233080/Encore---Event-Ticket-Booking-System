import { useState } from 'react'
import type { report, LedgerRow } from '../../../server/reports'
import type { Show } from '../../../shared/contracts'
import { currency, dateLabel, timeLabel } from '../api'
import { Retry, useRemote } from '../ui'
import { Header, type StudioProps } from './layout'
type Report = ReturnType<typeof report>
const metrics = [
  ['net', 'Net collections', 'money', 'Captured payments less refunds posted in the period.'],
  [
    'gross',
    'Gross ticket value',
    'money',
    'Ticket face value at booking, including later cancellations.',
  ],
  ['discounts', 'Discounts', 'money', 'Coupon savings at booking.'],
  [
    'collected',
    'Collected payments',
    'money',
    'Amount captured at checkout. Direct reservations contribute zero.',
  ],
  ['refunds', 'Refunds', 'money', 'Amount returned on the cancellation date.'],
  [
    'tickets',
    'Tickets sold',
    'count',
    'All tickets issued on the booking date, including later cancellations.',
  ],
  [
    'sellThrough',
    'Sell-through',
    'percent',
    'Currently confirmed tickets divided by capacity for events starting in the period.',
  ],
  [
    'averagePaid',
    'Average paid order',
    'money',
    'Captured payments divided by positive paid orders, before refunds.',
  ],
  [
    'redemptions',
    'Coupon redemptions',
    'count',
    'Orders with a redeemed code, including later refunds.',
  ],
  [
    'checkIn',
    'Check-in rate',
    'percent',
    'Admitted tickets divided by confirmed tickets for events starting in the period.',
  ],
  [
    'leadDays',
    'Booking lead time',
    'days',
    'Mean days from booking to event start across orders made in the period.',
  ],
] as const
function format(n: number, kind: string) {
  return kind === 'money'
    ? currency(n / 100)
    : kind === 'percent'
      ? n.toFixed(1) + '%'
      : kind === 'days'
        ? n.toFixed(1) + ' days'
        : n.toLocaleString('en-IN')
}
function csv(headers: string[], rows: (string | number | null)[][]) {
  const value = (v: unknown) => {
    const s = String(v ?? '')
    return (
      '"' +
      (/^[\s]*[=+@-]/.test(s) && typeof v !== 'number' ? "'" : '') +
      s.replaceAll('"', '""') +
      '"'
    )
  }
  const url = URL.createObjectURL(
    new Blob(['\ufeff' + [headers, ...rows].map((r) => r.map(value).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = 'encore-report.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export default function Reports({
  revision,
  refresh,
  overview = false,
}: { overview?: boolean } & StudioProps) {
  const [from, setFrom] = useState(''),
    [to, setTo] = useState(''),
    [event, setEvent] = useState(''),
    [metric, setMetric] = useState<(typeof metrics)[number]>(metrics[0]),
    [period, setPeriod] = useState('current')
  const params = new URLSearchParams()
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  if (event) params.set('eventId', event)
  const events = useRemote<Show[]>('/workspace/events', revision),
    r = useRemote<Report>('/workspace/report?' + params, revision)
  const d = r.data,
    rows = period === 'current' ? d?.rows : d?.previousRows,
    cohorts = period === 'current' ? d?.cohorts : d?.previousCohorts
  const cohort = ['sellThrough', 'checkIn'].includes(metric[0])
  function eligible(x: LedgerRow) {
    if (metric[0] === 'net') return !!x.reference
    if (metric[0] === 'refunds') return x.kind === 'refund' && !!x.reference
    if (x.kind !== 'sale') return false
    if (metric[0] === 'redemptions' || metric[0] === 'discounts') return !!x.coupon
    if (metric[0] === 'averagePaid' || metric[0] === 'collected') return x.collected > 0
    return true
  }
  const detail = (rows ?? []).filter(eligible)
  const heads = cohort
    ? ['Event', 'Capacity', 'Confirmed', 'Admitted']
    : [
        'Date (IST)',
        'Event',
        'Type',
        'Reference',
        'Tickets',
        'Gross (₹)',
        'Discount (₹)',
        'Cash movement (₹)',
        'Coupon',
        'Lead days',
      ]
  const data: (string | number | null)[][] = cohort
    ? (cohorts ?? []).map((e) => [e.name, e.capacity, e.sold, e.admitted])
    : detail.map((x) => [
        dateLabel(x.occurredAt, { year: 'numeric', month: 'short', day: 'numeric' }) +
          ' ' +
          timeLabel(x.occurredAt),
        x.event,
        x.kind,
        x.reference ?? x.bookingId,
        x.tickets,
        x.kind === 'sale' ? x.gross / 100 : 0,
        x.kind === 'sale' ? x.discounts / 100 : 0,
        (x.collected * (x.kind === 'sale' ? 1 : -1)) / 100,
        x.coupon,
        Number(((Date.parse(x.startsAt) - Date.parse(x.bookedAt)) / 86400000).toFixed(2)),
      ])
  const changes = new Map<string, { name: string; current: number; previous: number }>()
  for (const [records, k] of [
    [d?.rows ?? [], 'current'],
    [d?.previousRows ?? [], 'previous'],
  ] as const)
    for (const row of records) {
      const v = changes.get(row.eventId) ?? { name: row.event, current: 0, previous: 0 }
      v[k] += (row.kind === 'sale' ? 1 : -1) * row.collected
      changes.set(row.eventId, v)
    }
  return (
    <>
      <Header
        title={overview ? 'Sales overview' : 'Sales report'}
        subtitle="Collections and admissions · Bengaluru reporting dates"
      />
      <div className="studio-panel report-controls">
        <label>
          From
          <input
            type="date"
            value={from || d?.from || ''}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          Through
          <input type="date" value={to || d?.to || ''} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label>
          Event
          <select value={event} onChange={(e) => setEvent(e.target.value)}>
            <option value="">All assigned events</option>
            {events.data?.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </label>
        <button
          className="btn outline"
          onClick={() => {
            setFrom(
              new Date(Date.now() - 179 * 86400000).toLocaleDateString('en-CA', {
                timeZone: 'Asia/Kolkata',
              }),
            )
            setTo(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }))
          }}
        >
          Last six months
        </button>
      </div>
      {r.error ? (
        <Retry error={r.error} retry={refresh} />
      ) : d ? (
        <>
          <p>
            Comparing {d.from} – {d.to} with {d.previousFrom} – {d.previousTo}
          </p>
          <div className="report-metrics">
            {metrics.map((m) => {
              const value = d.current[m[0]],
                previous = d.previous[m[0]]
              return (
                <button
                  key={m[0]}
                  aria-pressed={metric[0] === m[0]}
                  onClick={() => {
                    setMetric(m)
                    document.getElementById('ledger')?.scrollIntoView({ block: 'start' })
                  }}
                >
                  <span>{m[1]}</span>
                  <strong>{format(value, m[2])}</strong>
                  <small>
                    {previous === 0
                      ? 'Previous period had a zero baseline'
                      : format(previous, m[2]) + ' previously'}
                  </small>
                </button>
              )
            })}
          </div>
          <section className="studio-panel">
            <h2>What changed net collections?</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {['Event', 'Current', 'Previous', 'Change'].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...changes]
                    .sort(
                      (a, b) =>
                        Math.abs(b[1].current - b[1].previous) -
                        Math.abs(a[1].current - a[1].previous),
                    )
                    .map(([id, v]) => (
                      <tr key={id}>
                        <td>
                          <button
                            className="text-link"
                            onClick={() => {
                              setEvent(id)
                              setMetric(metrics[0])
                            }}
                          >
                            {v.name}
                          </button>
                        </td>
                        {[v.current, v.previous, v.current - v.previous].map((n, i) => (
                          <td key={i}>{currency(n / 100)}</td>
                        ))}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            {!changes.size && <p>No transactions in either period.</p>}
          </section>
          {!!d.undatedRefunds.length && (
            <details className="studio-panel">
              <summary>
                {d.undatedRefunds.length} historical refunds have an unknown posting date
              </summary>
              <p>These pre-upgrade refunds cannot be allocated to a reporting period.</p>
              {d.undatedRefunds.map((r) => (
                <p key={r.reference}>
                  {r.event} · {currency(r.paise / 100)} · {r.reference}
                </p>
              ))}
            </details>
          )}
          <section className="studio-panel" id="ledger">
            <div className="panel-title">
              <h2>{metric[1]} details</h2>
              <button className="btn outline" onClick={() => csv(heads, data)}>
                Export filtered CSV
              </button>
            </div>
            <p>{metric[3]}</p>
            <label>
              Ledger period{' '}
              <select value={period} onChange={(e) => setPeriod(e.target.value)}>
                <option value="current">Current period</option>
                <option value="previous">Previous period</option>
              </select>
            </label>
            <div
              className="table-wrap ledger-scroll"
              role="region"
              aria-label="Sales ledger details"
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    {heads.map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.map((row, i) => (
                    <tr key={i}>
                      {row.map((v, j) => (
                        <td key={j}>
                          {cohort && j === 0 ? (
                            <a className="text-link" href={'#organizer/guests/' + cohorts![i].id}>
                              {v}
                            </a>
                          ) : (
                            (v ?? '—')
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!data.length && <p>No matching records in this period.</p>}
          </section>
        </>
      ) : (
        <p>Loading report…</p>
      )}
    </>
  )
}
