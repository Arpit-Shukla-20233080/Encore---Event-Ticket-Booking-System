import type { DatabaseSync } from 'node:sqlite'
import { transaction } from './transaction.ts'
import { hashPassword } from './auth.ts'

const places = [
  [
    'Windmills, Whitefield',
    'Whitefield',
    12.9825,
    77.7276,
    'Whitefield TTMC',
    '5B Road, EPIP Zone',
  ],
  [
    'Bangalore International Centre',
    'Domlur',
    12.9607,
    77.6388,
    'Domlur bus stand',
    '7, 4th Main Road',
  ],
  ['Ranga Shankara', 'JP Nagar', 12.9116, 77.5873, 'JP Nagar metro', '36/2, 8th Cross'],
  [
    'The Humming Tree, Indiranagar',
    'Indiranagar',
    12.9682,
    77.6417,
    'Indiranagar metro',
    '12th Main, HAL 2nd Stage',
  ],
  ['Cubbon Park', 'Central Bengaluru', 12.9763, 77.5929, 'Cubbon Park metro', 'Queens Road gate'],
  [
    'Museum of Art & Photography',
    'Ashok Nagar',
    12.9743,
    77.6013,
    'MG Road metro',
    '22, Kasturba Road',
  ],
  ['Copper Kettle Studio', 'Ulsoor', 12.9813, 77.6205, 'Halasuru metro', '14, Lake Road'],
  [
    'Lantern Courtyard',
    'Basavanagudi',
    12.9448,
    77.5741,
    'National College metro',
    '8, Market Lane',
  ],
  ['Peepal Playhouse', 'Malleswaram', 13.0035, 77.5707, 'Mantri Square metro', '26, Sampige Road'],
  ['East Gate Arena', 'Koramangala', 12.9341, 77.6129, 'Koramangala BDA stop', '42, 5th Block'],
  ['Paper Boat Hall', 'Jayanagar', 12.9296, 77.5824, 'Jayanagar metro', '18, 4th Block'],
  ['Rain Tree Pavilion', 'HSR Layout', 12.9105, 77.6451, 'HSR BDA Complex', '33, 14th Main'],
] as const
const programmes = [
  [
    'Comedy',
    'Last Metro Laughs',
    'A bilingual stand-up bill about missed connections and late shifts.',
    650,
    36,
  ],
  [
    'Workshop',
    'Indigo Print Room',
    'Carve a block and print a cotton scarf with the studio dyers.',
    700,
    24,
  ],
  [
    'Concert',
    'Monsoon Brass Club',
    'A nine-piece brass band reworks Kannada film melodies for the dance floor.',
    950,
    180,
  ],
  [
    'Family',
    'Shadow Puppet Sunday',
    'Build a paper puppet before a live folktale performance.',
    300,
    60,
  ],
  [
    'Theatre',
    'The Last Postcard',
    'Two actors follow a lost letter across three generations.',
    550,
    84,
  ],
  [
    'Sports',
    'Dawn Relay Club',
    'A timed team relay with beginner heats and a coached warm-up.',
    400,
    96,
  ],
] as const
const themes = [
  'First Light',
  'City After Dark',
  'The Courtyard Set',
  'Crossroads',
  'Homecoming',
  'Open House',
  'New Voices',
  'Second Wind',
]
const names = ['Ananya', 'Rohan', 'Ira', 'Nikhil', 'Leela', 'Samar', 'Tara', 'Dev']
const surnames = ['Nair', 'Das', 'Rao', 'Sen', 'Basu', 'Shah', 'Iyer', 'Rai']
const day = 86400000
export async function seedSeason(db: DatabaseSync, date: string) {
  if (db.prepare("SELECT 1 FROM settings WHERE key='season.v1'").get()) return
  const hash = await hashPassword('EncoreLocal2026!')
  const anchor = Date.parse(date + 'T12:00:00+05:30')
  if (!Number.isFinite(anchor)) throw Error('Invalid demo reference date')
  transaction(db, () => {
    if (db.prepare("SELECT 1 FROM settings WHERE key='season.v1'").get()) return
    const org = db.prepare('INSERT INTO organizations VALUES(?,?,?,?)')
    org.run(
      'district',
      'District Stage',
      'Independent music and live comedy across Bengaluru.',
      'desk@district.example',
    )
    org.run(
      'commons',
      'City Commons',
      'Neighbourhood workshops, theatre and family programmes.',
      'hello@commons.example',
    )
    const user = db.prepare('INSERT INTO users VALUES(?,?,?,?,?)')
    for (const [id, name, organization, role] of [
      ['owner', 'Anu Dev', 'district', 'owner'],
      ['second', 'Ravi Sen', 'commons', 'owner'],
      ['staff', 'Kiran Rao', 'district', 'staff'],
    ]) {
      user.run('demo-' + id, name, id + '@encore.test', hash, 'user')
      db.prepare('INSERT INTO memberships VALUES(?,?,?)').run('demo-' + id, organization, role)
    }
    for (let j = 0; j < 48; j++)
      user.run(
        'fan-' + j,
        names[j % 8] + ' ' + surnames[Math.floor(j / 8)],
        'fan' + j + '@encore.test',
        hash,
        'user',
      )
    places.forEach(([name, area, lat, lng, transit, address], i) => {
      const stepFree = i % 4 !== 3
      db.prepare('INSERT OR IGNORE INTO venues VALUES(?,?,?,?)').run(
        name,
        address + ', ' + area + ', Bengaluru',
        'Enter through the marked street gate and collect your wristband in the foyer.',
        stepFree
          ? 'Wheelchair-accessible entrance and accessible restroom.'
          : 'Steps at entry. Contact the desk for assistance.',
      )
      db.prepare(
        "UPDATE venues SET address=?, accessibility=? WHERE name=? AND accessibility='Contact the event desk to arrange access assistance.' AND address=?",
      ).run(
        address + ', ' + area + ', Bengaluru',
        stepFree
          ? 'Wheelchair-accessible entrance and accessible restroom.'
          : 'Steps at entry. Contact the desk for assistance.',
        name,
        [
          'Whitefield, Bengaluru',
          'Domlur, Bengaluru',
          'JP Nagar, Bengaluru',
          'Indiranagar, Bengaluru',
          'Central Bengaluru',
          'Kasturba Road, Bengaluru',
        ][i] ?? '',
      )
      db.prepare('INSERT INTO venue_details VALUES(?,?,?,?,?,?,?)').run(
        name,
        i % 2 ? 'commons' : 'district',
        area,
        lat,
        lng,
        transit,
        Number(stepFree),
      )
    })
    const codes = ['JAZZ-01', 'FORM-02', 'OFF-03', 'GLOW-04', 'RUN-05', 'PRINT-06']
    codes.forEach((code, i) =>
      db
        .prepare(
          "UPDATE events SET orgId=?,description=CASE WHEN description='' THEN ? ELSE description END WHERE code=? AND orgId IS NULL",
        )
        .run(
          i % 2 ? 'commons' : 'district',
          [
            'An intimate evening of modern jazz in Whitefield.',
            'Talks on the next generation of design in Bengaluru.',
            'A live ensemble stages an improvised drama.',
            'An evening of independent electronic music.',
            'A city park run with staggered starts.',
            'Make a limited edition art print with local artists.',
          ][i],
          code,
        ),
    )
    const insert = db.prepare(
      'INSERT INTO events(id,code,name,venue,category,startsAt,priceCents,seatsAvailable,orgId,description) VALUES(?,?,?,?,?,?,?,?,?,?)',
    )
    const book = db.prepare(
      'INSERT INTO bookings(id,userId,eventId,tickets,unitCents,totalCents,bookedAt,status) VALUES(?,?,?,?,?,?,?,?)',
    )
    const iso = (n: number) => new Date(n).toISOString()
    for (let i = 0; i < 90; i++) {
      const [category, title, description, price, capacity] = programmes[i % 6]
      const past = i < 60,
        venueIndex = (i + Math.floor(i / 12)) % 12,
        organization = venueIndex % 2 ? 'commons' : 'district'
      const place = places[venueIndex],
        id = 'series-' + i
      const offset = past ? -(180 - i * 3) : 1 + (i - 60) * 2
      const start = anchor + offset * day + (category === 'Sports' ? -5 : 7) * 3600000
      const unit = price * 100,
        theme = themes[Math.floor(i / 6) % themes.length]
      insert.run(
        id,
        'BLR-' + (100 + i),
        title + ' · ' + theme + ' at ' + place[1],
        place[0],
        category,
        iso(start),
        unit,
        capacity,
        organization,
        description,
      )
      if (i % 4 === 0 && organization === 'district')
        db.prepare('INSERT INTO assignments VALUES(?,?)').run('demo-staff', id)
      const promo = category === 'Workshop' ? 'PRINT' + i : null
      if (promo) db.prepare('INSERT INTO promotions VALUES(?,25,0,100,?,1)').run(promo, id)
      let remaining: number = capacity
      const demand = past
        ? category === 'Comedy'
          ? capacity
          : Math.round(capacity * (0.52 + (i % 4) * 0.1))
        : i === 66
          ? capacity
          : Math.max(2, Math.round(capacity * (0.5 - (i - 60) / 100)))
      let sold = 0
      for (let j = 0; sold < demand; j++) {
        const tickets = Math.min(1 + ((i + j) % 3), demand - sold),
          cancelled = j % 11 === 7
        const lead =
          category === 'Comedy' ? 18 + (j % 9) : category === 'Concert' ? 1 + (j % 7) : 3 + (j % 15)
        const campaignAge = (i * 11 + j * 7) % 35
        const purchased =
          cancelled && demand === capacity
            ? Math.min(anchor - 50 * day, start - 40 * day) - j * 60000
            : Math.min(anchor - day * (campaignAge + 1) - j * 60000, start - day * lead - j * 60000)
        const booking = 'ticket-' + i + '-' + j,
          quote = 'quote-' + i + '-' + j,
          uid = 'fan-' + ((i * 11 + j) % 48)
        const coupon = promo && j % 4 !== 0 ? promo : null,
          gross = unit * tickets,
          discount = coupon ? gross / 4 : 0
        book.run(
          booking,
          uid,
          id,
          tickets,
          unit,
          gross,
          iso(purchased),
          cancelled ? 'cancelled' : 'confirmed',
        )
        db.prepare('INSERT INTO quotes VALUES(?,?,?,?,?,?,?,?)').run(
          quote,
          uid,
          id,
          tickets,
          unit,
          discount,
          coupon,
          purchased + 900000,
        )
        db.prepare('INSERT INTO payments VALUES(?,?,?,?,?,?)').run(
          booking,
          quote,
          'EP-DEMO-' + i + '-' + j,
          ['test_card', 'test_upi', 'test_bank'][j % 3],
          gross - discount,
          cancelled ? 'refunded' : 'captured',
        )
        db.prepare(
          "INSERT INTO payment_attempts(quoteId,method,outcome,occurredAt) VALUES(?,?,'captured',?)",
        ).run(quote, ['test_card', 'test_upi', 'test_bank'][j % 3], iso(purchased))
        if (cancelled)
          db.prepare('INSERT INTO cancellations VALUES(?,?)').run(
            booking,
            iso(Math.min(anchor - day / 2, purchased + (1 + (j % 9)) * day, start - 3600000)),
          )
        else {
          remaining -= tickets
          sold += tickets
          if (past && j % 8 !== 0)
            db.prepare('INSERT INTO admissions VALUES(?,?,?)').run(
              booking,
              organization === 'district' ? 'demo-owner' : 'demo-second',
              iso(start - 1800000 + j * 1000),
            )
        }
      }
      db.prepare('UPDATE events SET seatsAvailable=? WHERE id=?').run(remaining, id)
    }
    db.prepare('INSERT INTO settings VALUES(?,?)').run('season.v1', date)
  })
}
