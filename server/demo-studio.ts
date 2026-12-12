import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { hashPassword } from './auth.ts'
import { transaction } from './transaction.ts'

// Sample transactions belong only to a local demo with an empty booking ledger.
export async function seedStudio(db: DatabaseSync, date: string) {
  const marker = 'studioDemoSeeded'
  if (db.prepare('SELECT 1 FROM settings WHERE key=?').get(marker)) return
  const sampleHash = await hashPassword(randomUUID())
  transaction(db, () => {
    if (db.prepare('SELECT 1 FROM settings WHERE key=?').get(marker)) return
    const offer = db.prepare(
      'INSERT OR IGNORE INTO promotions(code,percent,minCents,maxUses,eventId) VALUES(?,?,?,?,?)',
    )
    offer.run('ENCORE10', 10, 0, 500, null)
    offer.run('CREW20', 20, 150000, 75, null)
    const guides = db.prepare('INSERT OR IGNORE INTO venues VALUES(?,?,?,?)')
    const samples = [
      ['JAZZ-01', 'Whitefield, Bengaluru', 'Ask for the Encore list at the lobby desk.'],
      ['FORM-02', 'Domlur, Bengaluru', 'Collect your conference badge at reception.'],
      ['OFF-03', 'JP Nagar, Bengaluru', 'Collect tickets at the box office before doors.'],
      ['GLOW-04', 'Indiranagar, Bengaluru', 'Meet the event host at the main entrance.'],
      ['RUN-05', 'Central Bengaluru', 'Collect your race bib at the registration desk.'],
      ['PRINT-06', 'Kasturba Road, Bengaluru', 'Meet the workshop host in the foyer.'],
    ]
    const untouched = !db.prepare('SELECT 1 FROM bookings LIMIT 1').get()
    const attendees = ['Neha Rao', 'Kabir Shah', 'Maya Iyer', 'Ravi Menon']
    const ids = attendees.map((_, i) => 'sample-' + i)
    if (untouched)
      attendees.forEach((name, i) =>
        db
          .prepare('INSERT INTO users VALUES(?,?,?,?,?)')
          .run(ids[i], name, 'sample-' + ids[i] + '@encore.test', sampleHash, 'user'),
      )
    samples.forEach(([code, address, arrival], i) => {
      const event = db.prepare('SELECT * FROM events WHERE code=? AND archived=0').get(code)
      if (!event) return
      guides.run(
        event.venue,
        address,
        arrival,
        'Contact the event desk to arrange access assistance.',
      )
      if (!untouched || Date.parse(String(event.startsAt)) <= Date.parse(date + 'T00:00:00+05:30'))
        return
      const parties = [3, 1, 2, 4, 2, 0][i]
      for (let j = 0; j < parties; j++) {
        const seats = j + 1
        if (
          !db
            .prepare(
              'UPDATE events SET seatsAvailable=seatsAvailable-?,version=version+1 WHERE id=? AND seatsAvailable>=?',
            )
            .run(seats, event.id, seats).changes
        )
          continue
        db.prepare(
          'INSERT INTO bookings(id,userId,eventId,tickets,unitCents,totalCents,bookedAt) VALUES(?,?,?,?,?,?,?)',
        ).run(
          `opening-${i}-${j}`,
          ids[j],
          event.id,
          seats,
          event.priceCents,
          Number(event.priceCents) * seats,
          new Date(Date.parse(date + 'T00:00:00+05:30') - ((i + j) % 7) * 86400000).toISOString(),
        )
      }
    })
    db.prepare('INSERT INTO settings VALUES(?,?)').run(marker, '1')
  })
}
