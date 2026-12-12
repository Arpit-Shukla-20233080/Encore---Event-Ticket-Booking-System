# Encore

Encore is a Bengaluru ticketing platform built with React, TypeScript, Express and file-backed SQLite. The local season opens with **36 upcoming events, 60 past performances and 12 venues**. Two independent organizations share the catalog and keep their guest lists, promotions, team assignments and sales reports private.

![Bengaluru event discovery in Encore](docs/screenshots/discover.jpg)

## Run the demo

Use Node.js 24.12 or later in the 24.x line and npm. From the repository root run

```sh
npm ci
npm run dev
```

Open **http://127.0.0.1:5173**. The launcher starts Vite and an Express API on port 3001, creates or upgrades `data/encore.sqlite`, and seeds the demo. For the built application, run `npm run build` and launch `npm start` with `ENCORE_DEMO=1`. On PowerShell use `$env:ENCORE_DEMO='1'` in that terminal. Open **http://127.0.0.1:3001**.

All accounts below are fictional. Their local password is `EncoreLocal2026!`. Registration creates an attendee. **Attendee** opens event discovery. **Organizer** opens Organizer Studio as the District Stage owner. The **Organization workspace** selector offers both owners, door staff, and the platform administrator.

Studio has its own sign-in at `/#organizer`, navigation, account settings, and assistant. Its header shows the organization and signed-in role on desktop and mobile. Attendee pages display **Attendee** beside the Encore logo. People with workspace access can use **Switch to attendee view** or **Switch to organizer studio** in the account menu. Each view has a distinct URL, so refresh and browser Back preserve the context. This follows the separation between ticket discovery and event management in Eventbrite. [Attendee experience](https://www.eventbrite.com/help/en-us/articles/783059/) · [Organizer workspace](https://www.eventbrite.com/help/en-us/articles/891439/)

| Account | Email | Access |
| --- | --- | --- |
| Attendee | `guest@encore.test` | Own profile, receipts, calendar, saved events and waitlist |
| District Stage owner | `owner@encore.test` | District Stage inventory, venue guides, assigned staff, promotions, reports and audit history |
| City Commons owner | `second@encore.test` | Equivalent controls for City Commons |
| District Stage staff | `staff@encore.test` | Guest lists and check-in for individually assigned events |
| Platform administrator | `admin@encore.test` | Assessment event CRUD, seat replenishment and platform-wide Studio |

### Five-minute reviewer walkthrough

1. **Discover and arrive.** Choose **Attendee**, search for **The Jazz Assembly**, open **Venue map**, and select Windmills. Open the venue guide for the entrance, nearby transit, address and directions. Pricing, date, category, neighborhood and step-free filters also narrow the pins.
2. **Pay and recover the receipt.** Choose two tickets, apply **ENCORE10**, and continue to Encore Pay. The ₹1,500 subtotal becomes ₹1,350. Select **Decline test card**, press **Pay**, and approve locally. Retry with **Net banking** or **UPI**. Open **My bookings**, compare the payment reference, and download **Add to calendar**. Ask **What did I pay after the coupon?** and follow the receipt link.
3. **Investigate the decline.** Sign out from the initials menu. Choose **District Stage · Owner**. The dashboard compares seven Bengaluru dates with the preceding seven. On an untouched reference season, the owner sees ₹33,675 net against ₹60,950 previously. Refunds increased from ₹3,800 to ₹8,650. Activity from the attendee walkthrough can change these figures.
4. **Trace the change.** Find **The Last Postcard · City After Dark at JP Nagar** in the event contribution table. Select it and compare current and previous rows under **Net collections** or **Refunds**. Export the filtered CSV. **Last six months** broadens the investigation. The signed-in owner can also ask **Why were net sales lower this week?**
5. **Check the permission boundary.** Open **Organization and team** to inspect staff assignments. Sign in as **City Commons · Owner** and compare the event selector. **District Stage · Door staff** opens directly on assigned guests. The API checks membership and assignment independently on every request. [Scoped API and ledger tests](tests/workspace.test.ts)

| Encore Pay | Refund drill-down |
| --- | --- |
| ![Test checkout for a discounted order](docs/screenshots/gateway.jpg) | ![Event contribution and refund transaction rows](docs/screenshots/sales-report.jpg) |

[Venue map](docs/screenshots/venue-map.jpg) · [Ticket wallet](docs/screenshots/bookings.jpg) · [Mobile discovery](docs/screenshots/discover-mobile.jpg) · [Guest list](docs/screenshots/guest-list.jpg) · [Inventory](docs/screenshots/organizer.jpg)

## Seed, identity and durable storage

The first seed anchors dates to the current Bengaluru day. Set `ENCORE_REFERENCE_DATE=YYYY-MM-DD` before `npm run seed` to reproduce a season in a new database. The reference controls seed records. Live booking cutoffs use the server clock. The evaluation uses a fixed clock as well. Reruns use transactionally stored markers, so edited inventory, archived shows, attendee purchases and later activity survive. A fresh seed produces 2,310 bookings, including 2,298 simulated payments, 198 cancellations and 1,410 party admissions. Historic concert orders cluster near showtime, comedy sells out early, and Indigo Print Room workshops frequently use their event-specific promotion.

The assessment routes retain their original authorization and response contracts. Separate `/api/workspace` routes let an owner manage one organization. The cookie and bearer token resolve to the same server identity. Workspace reads use that identity and never take an organization from a client or a model. Event changes, team assignments, admissions, venue edits and promotion changes are audited. The public organization profile exposes its display name, description and contact channel. The attendee’s optional contact number, language, interests, budget and communication choice are available through their own profile. [API reference](docs/api.md)

Local demo mode requires a loopback listener. **Edit profile** sends an email-verification link. **Recover account** on the sign-in screen sends a reset link. The **Development mailbox** displays local demo mail and is shared by whoever controls that local demo. Links expire after 15 minutes and can be consumed once. A reset revokes all sessions. A signed-in password change revokes other sessions. Sessions expire after seven days and sign-out revokes the active session. Hosted email delivery requires a separate implementation.

SQLite enables foreign keys and WAL. `PRAGMA user_version` tracks transactional upgrades. Version 1 adds organizations, memberships, assignments, profiles, venue coordinates, payment attempts, refund dates, waitlists, drafts and auditing. Version 2 converts saved budgets to integer paise. Receipt columns ending in `Cents` are the original schema’s names for integer INR paise. API ticket prices and charges use rupees. The reporting API exposes integer paise. Owner/date, sale-date, refund-date, coupon and waitlist-event indexes support the wallet, period report, redemption and release queries. Reporting reads both periods in one SQLite snapshot.

### Backup, restore and restart

```sh
npm run db -- backup data/encore.sqlite backups/encore.sqlite
npm run db -- restore backups/encore.sqlite data/encore-restored.sqlite
```

Each command creates a new destination from a consistent SQLite snapshot, checks integrity and foreign keys, and publishes the validated file. Choose an unused destination path. To use the restored database, stop the server and set `DATABASE_PATH` to the restored file before restarting it. Opening an older database applies migrations automatically. Existing booking IDs, receipt amounts, inventory and retry keys survive. Refunds from older installations can lack a posting date. The report lists those references separately so a reviewer can reconcile the missing dates. [Upgrade and populated restore test](tests/upgrade.test.ts)

For a non-demo deployment, use a fresh persistent volume, HTTPS, `NODE_ENV=production` and a suitable `HOST` and `PORT`. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` and run `npm run seed -- --admin` to provision a platform admin. Production refuses a demo-seeded database. The deployment assumes one database host.

## Checkout and connected journeys

The quote binds the buyer, event, quantity, price and coupon for up to 15 minutes, capped at showtime. Payment approval rechecks the quote, inventory and lifetime coupon allowance in a write transaction. A unique buyer/retry key and a unique settled quote preserve one receipt. The browser saves pending checkout details in that tab before submitting. A lost response or reload looks up the receipt using the signed-in buyer and the original key.

| Test action | Expected result |
| --- | --- |
| Approve a test card, UPI or net-banking order | One payment, reference and stock debit |
| Approve the decline instrument | Bank decline, then retry on another instrument |
| Approve the timeout instrument | Timeout is recorded, the quote remains available until expiry |
| Choose **Cancel authorization** at the local approval screen | Cancellation is recorded and checkout returns to the method selector |
| Drop the successful response and refresh | The original receipt reopens, including when the last seat was sold |
| Cancel a confirmed booking before its start | The payment is refunded for the amount actually paid and inventory is restored once |
| Join a sold-out show’s waitlist, then release seats | **Account menu → Waitlist notifications** shows live stock and a route back to checkout |

The simulator collects no real financial credentials. Direct assessment bookings retain their gross ticket value without creating a collected payment. A waitlist alert offers availability to all waiting attendees. The first successful checkout claims inventory. A confirmed booking downloads an iCalendar event with a stable event UID, UTC start instant and venue. **Event drafts** copies reusable details and requires a different future start and a positive capacity. The new performance receives a new ID and a fresh ledger.

## Reporting definitions

Report boundaries use midnight in **Asia/Kolkata** (UTC+05:30), stored as half-open UTC ranges. The comparison immediately precedes the selected interval and has the same number of days. Every metric opens its underlying transaction or event cohort. The report shows empty periods and zero comparison baselines. CSV follows the chosen metric, period and event.

| Metric | Basis |
| --- | --- |
| Gross value, discounts, tickets sold | At booking date, before later cancellations. Gross equals quantity × purchase-time price. |
| Collected, refunds, net | Captured amount on booking date. Refund on cancellation date. Net equals collections minus posted refunds. |
| Average paid order | Captured paise divided by the number of positive paid orders, rounded to the nearest paise. |
| Coupon usage | Number of successful redemptions on booking date, including subsequently refunded orders. |
| Lead time | Mean elapsed days between booking and scheduled start across orders booked in the period. |
| Sell-through | Currently confirmed tickets divided by confirmed tickets plus remaining capacity, for shows starting in the period. |
| Check-in rate | Currently admitted tickets divided by confirmed tickets for that same event cohort. |

## Local assistant

Ask Encore prefers **Qwen2.5 3B Instruct** when the local Ollama service at `127.0.0.1:11434` lists `qwen2.5:3b`. Start Ollama and open Ask Encore. On a fresh machine, explicitly install the weights with `ollama pull qwen2.5:3b`. Encore uses the existing local copy on machines that already have it. This machine has the 3.1B-parameter Q4_K_M model, about 1.93 GB on disk. The upstream model card lists the Qwen Research license. [Model card](https://huggingface.co/Qwen/Qwen2.5-3B-Instruct)

Qwen interprets the question into a read-only lookup, category, name or activity keywords, date window, price ceiling, accessibility requirement and sort order. Express validates the fields, applies the signed-in user's permissions and builds the answer from SQLite records. For example, ask **I'd love to catch a gig in Whitefield. What's the cheapest ticket if I've only got 800 rupees?** The result shows the actual ticket price and links to the event. The answer identifies the model that handled the question. **Use instant search and lookup** skips inference. [Ollama structured outputs](https://docs.ollama.com/capabilities/structured-outputs)

On the test laptop (Intel i5-13420H, 16 GiB RAM, Windows x64), a CPU-only Qwen load and first Whitefield budget query took 24.78 seconds. Ollama reported 2.00 GB loaded and zero VRAM. With that model warm, all 13 browser evaluation cases passed, including account boundaries, nearby music, family discovery, and the Whitefield budget. Model-backed answers took 2.31–3.56 seconds. The concurrent catalog request and checkout quote completed in 7 ms. A separate run with hardware acceleration answered the Whitefield question in 1.37 seconds. Run `npm run build` and `npm run evaluate -- --model` with Ollama running to repeat the evaluation. [Evaluation runner](scripts/evaluate.ts)

### Optional browser model

```sh
npm run model:setup
npm run build
npm run evaluate
npm run evaluate -- --model
```

The first command explicitly downloads and verifies **SmolLM2-360M-Instruct, Q4_K_M GGUF**, 270,590,880 bytes. SHA-256 is `2fa3f013dcdd7b99f9b237717fa0b12d75bbb89984cc1274be1471a465bac9c2`. The Apache-2.0 model fits the measured laptop. We selected it for short, bounded questions and evaluated the resulting answers against seeded records. The weights live under `.cache/` and are excluded from Git and the bundle. `ENCORE_MODEL` may point to the same verified file elsewhere. [Model card](https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct) · [Quantized weights](https://huggingface.co/bartowski/SmolLM2-360M-Instruct-GGUF)

When the Ollama model is unavailable at startup, **Ask Encore** can load these optional weights with wllama 2.3.7, a WebAssembly build of llama.cpp. A dedicated browser worker uses one CPU thread, a 768-token context and batch size 64. It releases the model after 60 idle seconds. [Runtime](https://github.com/ngxson/wllama)

The browser model selects a lookup and a lead sentence from evidence. Express owns catalog filters, account scope, receipt amounts, availability and report arithmetic. Event descriptions are excluded from the model instruction path. The four read-only lookup areas are catalog, venue, own receipts and authorized organizer reporting. The UI labels the deterministic path **Search and lookup** when weights or inference are unavailable. The assistant uses the latest three receipts and the latest seven reporting dates for sales explanations.

Try **music events near me** to find available music and concerts in Bengaluru. Allow browser location to see the closest five by straight-line distance, or choose a neighborhood. You can browse the citywide results while the browser waits for location permission.

The fixed evaluation includes accessible comedy this weekend, a discounted receipt, transit, a clarification, a missing event, another attendee’s receipts, an attendee requesting analytics, an owner investigating sales, a second account with no payments, and a misleading instruction in an event description. The first model run scored 9/10 when an ambiguous question triggered a catalog search. After correcting that route, **10/10 application answers and permission outcomes passed**. Eight returned local-model answers. The other two exercised denial paths. The lookup-only run also passed 10/10. These scores measure this fixture, including the server’s factual and permission checks. [Evaluation runner](scripts/evaluate.ts)

| Browser SmolLM2 measurements on Windows x64, Intel Core i5-13420H, 16 GiB RAM, headless Chrome | Result |
| --- | --- |
| First model-backed question | 27.97 s |
| Model-backed answers across the fixture | 7.67–30.62 s |
| Incremental Chrome process working set after the first answer | 653 MiB across sampled browser processes |
| Catalog request plus checkout quote during inference | 9 ms combined |
| Lookup-only API queries | 2–19 ms in the recorded run |

## Venue maps

Leaflet 1.9.4 synchronizes the filtered list, keyboard venue selector and pins. **Near me** requests the browser’s location on click and computes the closest matching pinned venue locally. The demo ships venue coordinates, addresses, transit and entrance guidance. These are illustrative Bengaluru venue guides. External directions and raster tiles require network access. The local event list, pin selection and address data stay usable when tiles fail.

The map attributes © OpenStreetMap contributors. It requests visible tiles over HTTPS with the browser’s cache and referrer. Public tiles have best-effort availability and prohibit bulk downloads and offline prefetch. A high-traffic installation needs its own suitable tile arrangement. [Leaflet](https://leafletjs.com/) · [OpenStreetMap tile policy](https://operations.osmfoundation.org/policies/tiles/) · [Attribution](https://www.openstreetmap.org/copyright)

## Verification and submission

```sh
npm run format:check
npm test
npx playwright install chromium
npm run report
```

`npm run report` runs TypeScript, Vite, API and persistence tests with 90% line and 85% branch gates, and Playwright against an isolated database and the built application. Set `PLAYWRIGHT_CHANNEL=chrome` to use installed Google Chrome, and `ENCORE_SCREENSHOTS=1` to refresh screenshots. Model evaluation with `--model` also uses Playwright and requires the explicit model setup and build. [Measured verification report](docs/test-report.md) · [Browser journeys](e2e/) · [CI](.github/workflows/verify.yml)

A clean bundle clone installed 174 packages with `npm ci`. Its production build, all 31 server tests and all 13 browser tests passed. Server coverage measured 95.54% of lines and 88.44% of branches. A separate launch recovered the same booking and session after stopping and restarting Express. A populated upgrade from the exact prior Git schema retained the original receipt, stock and budget, and the restored database passed integrity and foreign-key checks with 2,299 bookings.

The regression suite covers independent SQLite writers racing for the final seat, the last coupon redemption, transactional refunds, single-use recovery, staff assignments, reporting isolation, migration, backup and restart. Browser coverage includes keyboard checkout, mobile layout, automated WCAG A/AA checks, dropped responses across reloads, tile failure, calendar ownership and the owner’s CSV drill-down.

## My AI Usage

OpenAI Codex worked from the supplied assessment in a fresh repository. It read the PDF, proposed the storage model, authored the tests and implementations, designed the React interface, ran the verification commands, inspected screenshots and drafted this documentation. OpenAI's built-in image generation tool produced the hero photograph. The CSS posters, event names and layouts were created for this application. [Artwork prompt and asset](docs/artwork.md)

AI made it practical to turn edge cases into executable tests during development. It also made mistakes that the tests exposed. An early inventory validator rejected zero available seats. An early browser flow could complete a purchase on the server and leave the buyer without a receipt after a dropped response. Both fixes have failing-test commits followed by passing implementations. The accessibility audit also caught a mismatch between the visible initials and the account button's accessible name.

The task direction came from the requester. Implementation, testing and documentation in this session were AI-assisted throughout. The commit history identifies Codex as a co-author. The saved conversation and tool records accompany the project in [prompts/](prompts/).

The follow-up request expanded the platform into a shopper experience and a dedicated organizer workspace. The feature guide reproduces the two project requests and explains the delivered work in 18 retrospective master prompts and answers. [Master prompt guide](prompts/MASTER-PROMPTS.md)

For product research, Codex consulted BookMyShow's Bengaluru event discovery and organizer offerings, including browsing, coupons, reporting and gate entry. Encore's code, visual identity, payment simulator and studio were developed for this repository. [Event discovery](https://in.bookmyshow.com/explore/events-bengaluru) · [Organizer services](https://in.bookmyshow.com/list-your-show/)

For the season expansion, Codex read the assessment and existing flows, ran failing tests before the ledger and authorization changes, and exercised a real CPU model. Browser tests exposed stale inventory on the waitlist return journey. An independent chronological inventory check also exposed a synthetic sellout whose historical reservations briefly exceeded capacity. Both checks informed the final implementation.

## Restore the submission

```sh
git bundle verify Arpit-Shukla.bundle
git clone Arpit-Shukla.bundle encore
cd encore
npm ci
npm run dev
```

Bundle verification runs inside a Git repository. The bundle can be cloned directly from another directory. Regenerate it with `git bundle create Arpit-Shukla.bundle --all` after committing the intended source, test report, screenshots and session artifacts.
