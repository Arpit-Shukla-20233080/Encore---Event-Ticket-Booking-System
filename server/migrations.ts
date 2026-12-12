import type { DatabaseSync } from 'node:sqlite'
import { transaction } from './transaction.ts'

// Version zero is the assessment database. Its tables and primary keys stay in place.
export function migrate(db: DatabaseSync) {
  transaction(db, () => {
    const version = Number(db.prepare('PRAGMA user_version').get()!.user_version)
    if (version > 2) throw Error('This database requires a newer version of Encore.')
    if (version === 2) return
    if (version === 0)
      db.exec(`
 CREATE TABLE organizations(id TEXT PRIMARY KEY,name TEXT NOT NULL,description TEXT NOT NULL,contact TEXT NOT NULL) STRICT;
 CREATE TABLE memberships(userId TEXT PRIMARY KEY REFERENCES users(id),orgId TEXT NOT NULL REFERENCES organizations(id),role TEXT NOT NULL CHECK(role IN ('owner','staff'))) STRICT;
 ALTER TABLE events ADD COLUMN orgId TEXT REFERENCES organizations(id);
 ALTER TABLE events ADD COLUMN description TEXT NOT NULL DEFAULT '';
 ALTER TABLE events ADD COLUMN policy TEXT NOT NULL DEFAULT 'Cancel before the scheduled start for a full refund of your payment.';
 CREATE INDEX org_events ON events(orgId,startsAt);
 CREATE TABLE assignments(userId TEXT REFERENCES memberships(userId) ON DELETE CASCADE,eventId TEXT REFERENCES events(id),PRIMARY KEY(userId,eventId)) STRICT;
 CREATE TABLE venue_details(name TEXT PRIMARY KEY REFERENCES venues(name),orgId TEXT REFERENCES organizations(id),neighborhood TEXT NOT NULL DEFAULT '',lat REAL CHECK(lat BETWEEN -90 AND 90),lng REAL CHECK(lng BETWEEN -180 AND 180),transit TEXT NOT NULL DEFAULT '',stepFree INTEGER NOT NULL DEFAULT 0 CHECK(stepFree IN (0,1))) STRICT;
 CREATE TABLE profiles(userId TEXT PRIMARY KEY REFERENCES users(id),phone TEXT NOT NULL DEFAULT '',language TEXT NOT NULL DEFAULT '',neighborhood TEXT NOT NULL DEFAULT '',updates INTEGER NOT NULL DEFAULT 0,verified INTEGER NOT NULL DEFAULT 0) STRICT;
 CREATE TABLE account_links(digest TEXT PRIMARY KEY,userId TEXT NOT NULL REFERENCES users(id),purpose TEXT NOT NULL CHECK(purpose IN ('verify','reset')),expires INTEGER NOT NULL) STRICT;
 CREATE TABLE demo_mail(digest TEXT PRIMARY KEY REFERENCES account_links(digest) ON DELETE CASCADE,token TEXT NOT NULL) STRICT;
 CREATE TABLE cancellations(bookingId TEXT PRIMARY KEY REFERENCES bookings(id),cancelledAt TEXT NOT NULL) STRICT;
 CREATE INDEX refund_date ON cancellations(cancelledAt);
 CREATE INDEX sale_date ON bookings(bookedAt,eventId);
 CREATE TABLE payment_attempts(id INTEGER PRIMARY KEY,quoteId TEXT NOT NULL REFERENCES quotes(id),method TEXT NOT NULL,outcome TEXT NOT NULL CHECK(outcome IN ('captured','declined','cancelled','timeout')),occurredAt TEXT NOT NULL) STRICT;
 CREATE TABLE waitlist(userId TEXT REFERENCES users(id),eventId TEXT REFERENCES events(id),PRIMARY KEY(userId,eventId)) STRICT;
 CREATE INDEX waiting_event ON waitlist(eventId);
 CREATE TABLE notifications(id INTEGER PRIMARY KEY,userId TEXT NOT NULL REFERENCES users(id),eventId TEXT NOT NULL REFERENCES events(id),createdAt TEXT NOT NULL) STRICT;
 CREATE TABLE audit(id INTEGER PRIMARY KEY,orgId TEXT REFERENCES organizations(id),actor TEXT NOT NULL REFERENCES users(id),action TEXT NOT NULL,target TEXT NOT NULL,occurredAt TEXT NOT NULL) STRICT;
 CREATE INDEX org_audit ON audit(orgId,id);
 CREATE TABLE drafts(id TEXT PRIMARY KEY,sourceId TEXT NOT NULL REFERENCES events(id),orgId TEXT REFERENCES organizations(id),name TEXT NOT NULL,venue TEXT NOT NULL,category TEXT NOT NULL,priceCents INTEGER NOT NULL,description TEXT NOT NULL,policy TEXT NOT NULL) STRICT;
 PRAGMA user_version=1;
 `)
    db.exec(`CREATE TABLE preferences_v2(userId TEXT PRIMARY KEY REFERENCES users(id),categories TEXT NOT NULL,maxPaise INTEGER CHECK(maxPaise>=0)) STRICT;
 INSERT INTO preferences_v2 SELECT userId,categories,CAST(round(maxPrice*100) AS INTEGER) FROM preferences;
 DROP TABLE preferences;
 ALTER TABLE preferences_v2 RENAME TO preferences;
 PRAGMA user_version=2;`)
  })
}
