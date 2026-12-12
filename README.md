# Encore

Encore is a full-stack ticketing platform for live events in Bengaluru. An attendee can find a show that fits their interests and budget, apply an offer, and pay through a simulated gateway. Organizers use Encore Studio to run the box office, publish venue guides, manage promotions and check in guests.

![Encore discovery with a featured concert and the upcoming event lineup](docs/screenshots/discover.jpg)

## Run locally

Install **Node.js 24.12 or later in the 24.x line** and npm. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open **http://127.0.0.1:5173**. Vite runs the React SPA on port 5173 and proxies API requests to Express on port 3001. The first development start creates `data/encore.sqlite`, six events dated relative to that start, and two local accounts. Subsequent starts preserve edits, reservations and cancellations. Node 24.12 may print an experimental SQLite warning during startup.

Choose **Attendee** or **Organizer** on the sign-in screen for one-click local access. **Create an account** exercises registration and starts a separate ticket wallet.

| Local account | Email | Password |
| --- | --- | --- |
| Attendee | `guest@encore.test` | `EncoreLocal2026!` |
| Organizer | `admin@encore.test` | `EncoreLocal2026!` |

### Try the two experiences

1. **Attendee.** Search for **Windmills**, choose two Jazz Assembly tickets, and apply **ENCORE10**. A ₹1,500 order becomes ₹1,350. Continue to Encore Pay, select the decline test card, then retry with UPI. Your wallet shows the discounted receipt. Cancelling before the show restores both seats and marks the demo payment refunded.
2. **Discovery.** Open a venue name for its arrival instructions, bookmark an event, then open **For you**. Choose **Sports** and a ₹500 budget to surface City Stride. The saved list and preferences follow the account across sessions. Trending ranks upcoming, available shows by confirmed ticket quantity purchased in the last seven days.
3. **Organizer.** Sign out through the initials in the header and enter the organizer demo. Studio opens on sales and admissions. Select a show in the performance table to open its guest list, check in a party or export the filtered list. The sidebar also opens inventory, venues and promotions.

Encore Pay uses predefined test instruments for cards, UPI and wallet authorization. It runs entirely on the local service, requires no merchant account, and moves no funds. Studio uses the assessment's existing admin role across the whole catalog. The local seed adds two offers and venue guides. An empty demo ledger also receives sample reservations so the first dashboard has sales to explore. Existing user bookings are preserved.

### Run the built application

```sh
npm run seed
npm run build
npm start
```

Open **http://127.0.0.1:3001**. Express serves the compiled SPA and the API from the same origin. Use the local credentials above to sign in. The development launcher also enables the demo shortcuts. To run each development process in a separate terminal, use `npm run seed` once, then `npm run dev:api` and `npm run dev:web`.

| Setting | Purpose | Default |
| --- | --- | --- |
| `DATABASE_PATH` | SQLite file on a writable persistent volume | `data/encore.sqlite` |
| `HOST`, `PORT` | Express listener | `127.0.0.1`, `3001` |
| `ENCORE_DEMO` | `1` enables local seed accounts and sign-in shortcuts | Off outside `npm run dev` |
| `NODE_ENV` | `production` enables Secure cookies and refuses a demo-seeded database | Local mode |

For a hosted installation, build the SPA, use a fresh persistent database, set `NODE_ENV=production` and `HOST=0.0.0.0`, and terminate HTTPS at the reverse proxy. To provision the first organizer, supply `ADMIN_EMAIL` and `ADMIN_PASSWORD` through the host environment, select the same `DATABASE_PATH`, then run `npm run seed -- --admin`. The provisioning command accepts a new address and a password of 12–128 characters. Start the app with `npm start`. Regular registration always creates an attendee.

## Verify the submission

```sh
npm test
npm run coverage
npx playwright install chromium
npm run report
```

`npm run report` type-checks, builds, runs the API suite with coverage gates, tests the compiled application in a browser, and writes the measured results to disk. The browser suite launches an isolated server on port 4317 with a temporary database. To use installed Google Chrome, set `PLAYWRIGHT_CHANNEL=chrome`. To regenerate the screenshots as part of the run, set `ENCORE_SCREENSHOTS=1`. Linux CI installs browser libraries via `npx playwright install --with-deps chromium`.

**The recorded clean-restore run passed 25 server tests and 10 browser tests.** It exercised separate SQLite writers, transaction rollback, competing coupon redemptions, lost responses, refunds, personalized results, admission, mobile layout and keyboard operation. The accessibility audit covers five rendered screens. Every push and pull request is configured to rerun formatting, build and verification. [Dated test report](docs/test-report.md) · [CI workflow](.github/workflows/verify.yml)

### Assessment requirements and evidence

| Requirement | Implementation | Executable evidence |
| --- | --- | --- |
| Registration, login, token authentication, admin authorization | Expiring opaque sessions, salted password derivation, server-side role checks | [Authentication tests](tests/auth.test.ts), [catalog permissions](tests/events.test.ts) |
| Persistent event CRUD, unique codes and seat replenishment | File-backed SQLite, canonical codes, unique constraint, transactionally checked edits | [Event routes](server/events.ts), [catalog tests](tests/events.test.ts) |
| Upcoming list and combined search | Name, venue, category, inclusive date and price ranges, literal text matching | [Search tests](tests/events.test.ts) |
| Ticket quantities, exact totals and booking timestamps | Positive integer quantities, conditional inventory update, purchase-time price snapshot in paise | [Booking tests](tests/bookings.test.ts) |
| Owned bookings and cancellation | Owner-scoped wallet, pre-start cutoff, one-time stock restoration, retained history | [Booking routes](server/bookings.ts), [browser journeys](e2e/journeys.spec.ts) |
| Responsive React SPA with HTML5, CSS3 and Tailwind | Registration, sign-in, discovery, quantity picker, wallet, organizer forms, sold-out and started states | [Browser journeys](e2e/journeys.spec.ts), [accessibility checks](e2e/accessibility.spec.ts) |
| Test-first development and AI disclosure | Fresh repository, failing-test commits, implementations and refactors, AI co-author trailers | `git log --reverse --format=full`, [session history](prompts/) |

### Screens from the running application

| Reserve tickets | Ticket wallet |
| --- | --- |
| ![Checkout with a two-ticket price breakdown](docs/screenshots/checkout.jpg) | ![Confirmed tickets with cancellation control](docs/screenshots/bookings.jpg) |

| Encore Studio | Encore Pay |
| --- | --- |
| ![Organizer metrics, sales activity and event performance](docs/screenshots/studio.jpg) | ![Demo UPI checkout with applied discount](docs/screenshots/gateway.jpg) |

The mobile layout keeps filters and workspace navigation scrollable. [Personalized picks](docs/screenshots/personalized.jpg) · [Guest check-in](docs/screenshots/guest-list.jpg) · [Organizer inventory](docs/screenshots/organizer.jpg) · [Mobile discovery](docs/screenshots/discover-mobile.jpg)

## System design

```mermaid
flowchart LR
  UI[React and Tailwind SPA] -->|Same-origin JSON and session cookie| API[Express routes]
  Client[API client] -->|Bearer token| API
  API --> Auth[Session and role checks]
  Auth --> Catalog[Catalog and search]
  Auth --> Orders[Booking and cancellation]
  Auth --> Studio[Sales, venues, admissions and offers]
  Orders --> Quotes[Quote and simulated authorization]
  Quotes --> DB
  Studio --> DB
  Catalog --> DB[(SQLite on disk)]
  Orders -->|Single write transaction| DB
```

The implementation uses one deployable service. Express routes validate input with Zod. Shared TypeScript contracts connect responses to the SPA. SQLite stores users, session digests, events and bookings. Foreign keys, unique indexes and check constraints enforce relationships, code uniqueness, non-negative inventory, valid statuses and receipt arithmetic. Parameterized statements supply the data to each query.

**A checkout has one commit point.** The server takes a write transaction with `BEGIN IMMEDIATE`, looks for an existing buyer-scoped retry key, checks the event time and optional quoted price, decrements inventory with `WHERE seatsAvailable >= ?`, and inserts the receipt. Any failure rolls both writes back. The client reuses its key for the same attempt. If it loses the response, **Check booking status** retrieves the receipt with a read-only request, even if the event just sold out. [Checkout implementation](server/bookings.ts) · [Independent-writer test](tests/durability.test.ts)

**Receipts keep the purchase price.** The API accepts rupees with up to two decimal places. Storage and multiplication use integer paise. The current event price can change independently of the receipt's unit price and total. Times are stored as UTC instants. The UI labels venue times in IST. The server clock decides whether sales and cancellations are still open.

**Offers and payments settle with inventory.** A checkout quote belongs to one buyer, event and quantity. It expires after fifteen minutes or at event start, whichever arrives first. Quotes leave the seats available to other buyers. Confirmation rechecks price, stock, offer activation and remaining redemptions in the write transaction. A declined test instrument leaves inventory untouched. The receipt preserves the assessment's gross ticket total and records the actual discounted amount separately. The original direct booking API remains available for kata clients and creates a reservation without a payment record. [Commerce implementation](server/commerce.ts) · [Checkout and operations tests](tests/experience.test.ts)

**Studio reads the same ledger.** Booked value totals confirmed discounted payment amounts plus the face value of direct reservations. Check-in admits the whole party once. A later eligible cancellation reverses admission, inventory and simulated payment together. Coupon usage counts successful lifetime redemptions, including subsequently refunded orders. [Operations routes](server/studio.ts) · [Browser walkthroughs](e2e/platform.spec.ts)

**Concurrent edits have explicit outcomes.** Booking, cancellation and seat additions increment the event version. The organizer form sends its observed version on edit. A stale edit receives HTTP 409. Deleting an upcoming event with confirmed bookings also returns 409. Other deletions archive the event, keeping its code reserved and historical receipts readable.

**Sessions can be revoked.** Passwords use scrypt and random per-account salts. Only digests of the random bearer tokens are persisted. The browser authenticates with an HttpOnly, SameSite=Strict cookie. Production cookies require HTTPS. Sessions expire after seven days, logout revokes the current session, and login and registration have per-IP rate limits. API responses carry a request ID and a no-store cache policy.

**Operating envelope.** SQLite WAL permits readers during a write. Writers serialize on one database file and wait up to five seconds for a lock. This deployment assumes a single host with local persistent storage. A multi-host ticket sale would need a shared transactional database and shared rate-limit state. The checkout invariant and independent-writer test define what a future database adapter must preserve.

The [API reference](docs/api.md) includes every assessment endpoint, request and response shapes, filter bounds, and error behavior.

## My AI Usage

OpenAI Codex worked from the supplied assessment in a fresh repository. It read the PDF, proposed the storage model, authored the tests and implementations, designed the React interface, ran the verification commands, inspected screenshots and drafted this documentation. OpenAI's built-in image generation tool produced the hero photograph. The CSS posters, event names and layouts were created for this application. [Artwork prompt and asset](docs/artwork.md)

AI made it practical to turn edge cases into executable tests during development. It also made mistakes that the tests exposed. An early inventory validator rejected zero available seats. An early browser flow could complete a purchase on the server and leave the buyer without a receipt after a dropped response. Both fixes have failing-test commits followed by passing implementations. The accessibility audit also caught a mismatch between the visible initials and the account button's accessible name.

The task direction came from the requester. Implementation, testing and documentation in this session were AI-assisted throughout. The commit history identifies Codex as a co-author. The saved conversation and tool records accompany the project in [prompts/](prompts/).

The follow-up request expanded the platform into a shopper experience and a dedicated organizer workspace. The feature guide reproduces the two project requests and explains the delivered work in 18 retrospective master prompts and answers. [Master prompt guide](prompts/MASTER-PROMPTS.md)

For product research, Codex consulted BookMyShow's Bengaluru event discovery and organizer offerings, including browsing, coupons, reporting and gate entry. Encore's code, visual identity, payment simulator and studio were developed for this repository. [Event discovery](https://in.bookmyshow.com/explore/events-bengaluru) · [Organizer services](https://in.bookmyshow.com/list-your-show/)

## Git bundle

The assessment delivery uses a self-contained Git bundle. To restore it in a new directory, run:

```sh
git clone Arpit-Shukla.bundle encore
cd encore
npm ci
npm run dev
```

To reproduce the bundle from a checkout, commit the intended contents, run `git bundle create Arpit-Shukla.bundle --all`, then `git bundle verify Arpit-Shukla.bundle`. The bundle contains the committed source, documentation, screenshots, test report, session history and Git history. Local databases are created at runtime.
