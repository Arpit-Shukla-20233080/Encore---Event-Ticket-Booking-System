# Encore

Encore is a full-stack event ticketing platform for Bengaluru. An attendee can find a show, pay with a test instrument, and recover the same receipt after a lost connection. An organizer can trace a change in sales from a weekly total down to the bookings and refunds that explain it.

Built for the **Incubyte Event Ticket Booking System** assessment with React, TypeScript, Express and SQLite. The demo starts with **36 upcoming events, 60 past performances, 12 venues and two independent organizations**.

[Run locally](#run-the-demo) · [Take the tour](#five-minute-walkthrough) · [Architecture](#architecture) · [API](#api) · [Verification](#testing-and-verification) · [Assessment evidence](#assessment-requirements-and-evidence)

## Run the demo

Use **Node.js 24.12 or newer in the 24.x line** and npm. SQLite is built into this Node runtime. The default demo runs with local test payments and works without a model download.

```sh
git clone https://github.com/Arpit-Shukla-20233080/Encore---Event-Ticket-Booking-System.git encore
cd encore
npm ci
npm run dev
```

Open the [attendee storefront](http://127.0.0.1:5173) or [Organizer Studio](http://127.0.0.1:5173/#organizer). On first launch, the server creates and seeds `data/encore.sqlite`. Later launches reopen it. Vite serves the UI on port 5173 and forwards `/api` to Express on port 3001. A healthy database connection returns `{"status":"ok"}` from the [health endpoint](http://127.0.0.1:3001/api/health).

### Demo accounts

Use the sign-in screen’s demo buttons, or sign in with an email below and the shared fictional password `EncoreLocal2026!`. **Attendee** opens discovery. **Organizer** opens the District Stage owner workspace. The **Organization workspace** selector also offers the second owner, door staff and platform admin.

| Role | Email | What to try |
| --- | --- | --- |
| Attendee | `guest@encore.test` | Search and save shows, use a coupon, manage bookings and join a waitlist |
| District Stage owner | `owner@encore.test` | Manage inventory, offers, venues and staff. Investigate sales and export transactions |
| City Commons owner | `second@encore.test` | Open the same Studio tools with a different organization’s events and guests |
| District Stage door staff | `staff@encore.test` | Find a guest and check in their party at an assigned event |
| Platform administrator | `admin@encore.test` | Create, edit, replenish and archive events across the catalog |

New registrations start as attendees. Studio displays the active organization and role in its header. An account with workspace access can switch views explicitly from the account menu.

## Five-minute walkthrough

| Attendee discovery | Organizer Studio |
| --- | --- |
| ![Attendee storefront with the Bengaluru lineup and event filters](docs/screenshots/discover.jpg) | ![Organizer Studio sales overview with organization navigation and event performance](docs/screenshots/studio.jpg) |

1. **Find a show.** Enter as the attendee and search for **The Jazz Assembly**. Open **Venue map** and select **Windmills, Whitefield** to see its entrance, transit and accessibility information.
2. **Buy two tickets.** Apply `ENCORE10`. Two ₹750 tickets total ₹1,500 before the coupon and ₹1,350 after it. In **Encore Pay**, try **Decline test card**, then retry with **UPI**. Open **My bookings** for the payment reference, calendar download and cancellation option.
3. **Investigate a drop in sales.** Sign out and enter as the District Stage owner. On the untouched demo, seven-day net collections fell from ₹60,950 to ₹33,675 while refunds rose from ₹3,800 to ₹8,650. A purchase or refund made during the tour changes the live totals.
4. **Find the rows behind the number.** In the event contribution table, select **The Last Postcard · City After Dark at JP Nagar**. Compare **Net collections** and **Refunds** across the two periods, then export the filtered rows. Sign in as the City Commons owner to see how the event list changes with organization membership.

[Payment screen](docs/screenshots/gateway.jpg) · [Refund drill-down](docs/screenshots/sales-report.jpg) · [Guest list](docs/screenshots/guest-list.jpg) · [Mobile discovery](docs/screenshots/discover-mobile.jpg)

For a return visit, the attendee’s **For you** page uses saved interests and budget to recommend shows. Trending events reflect recent confirmed ticket purchases. In Studio, an owner can duplicate a performance into a draft, set a new date and capacity, and publish it with a fresh guest list. [Personalized discovery](docs/screenshots/personalized.jpg) · [Draft publication journey](e2e/extension.spec.ts)

## Architecture

Encore runs as one Express application with a file-backed SQLite database. The attendee storefront and Organizer Studio share a React application and design system. Each workspace has its own navigation and routes. The API resolves the caller’s identity and checks access for every protected operation.

```mermaid
flowchart LR
    accTitle: Encore runtime architecture
    accDescr: Two browser workspaces use Express for authorized database operations. Ask Encore can call local Ollama, and the venue map loads external tiles.
    subgraph Browser["React SPA"]
        Attendee["Attendee storefront"]
        Studio["Organizer Studio"]
    end
    Attendee --> API["Express REST API"]
    Studio --> API
    API --> Services["Authorized ticketing<br/>and report queries"]
    Services --> DB[("SQLite on disk")]
    Services -.->|"Interpret question"| Ollama["Local Ollama<br/>Qwen 3B"]
    Attendee -.->|"Map tiles"| Tiles["OpenStreetMap"]
```

| Layer | Responsibilities | Source |
| --- | --- | --- |
| Browser | React and TypeScript render both workspaces. Vite builds the SPA, Tailwind and CSS style it, and Leaflet renders venue maps. | [React UI](web/src/) |
| HTTP API | Express handles requests, Zod validates input, and session middleware resolves the caller. | [Express app](server/app.ts) · [Access rules](server/scope.ts) |
| Booking and reporting | Seat allocation, coupon redemption, payment settlement, refunds and period comparisons | [Bookings](server/bookings.ts) · [Commerce](server/commerce.ts) · [Reports](server/reports.ts) |
| Persistence | SQLite transactions, migrations, seed data and backup tooling | [Store](server/store.ts) · [Migrations](server/migrations.ts) · [Season](server/season.ts) |
| Shared types | TypeScript representations used by the browser and server | [Contracts](shared/contracts.ts) |

### Authentication and access control

Passwords use salted scrypt hashes. Sign-in creates a revocable seven-day session, represented by an HTTP-only cookie in the browser or a bearer token for API clients. Studio checks organization membership on the server. A District Stage owner can manage District Stage events, door staff can admit guests only at assigned events, and an attendee can read only their own receipts. [Session implementation](server/auth.ts) · [Cross-organization permission tests](tests/workspace.test.ts)

### How checkout recovers a lost receipt

A quote fixes the buyer, event, quantity, price and coupon until its expiry, capped at showtime. The browser saves a buyer-specific retry key in the tab before submitting payment. The server rechecks the quote and remaining stock inside one write transaction.

```mermaid
sequenceDiagram
    accTitle: Recovering a committed ticket purchase
    accDescr: The browser requests a quote and submits a retry key. If confirmation is lost after the database commits, a receipt lookup returns the existing booking.
    participant UI as Attendee browser
    participant API as Express API
    participant DB as SQLite
    UI->>API: Request a quote for seats and coupon
    API->>DB: Store priced quote and expiry
    API-->>UI: Return amount due and quote ID
    UI->>API: Approve test payment with quote ID and retry key
    API->>DB: Validate, debit stock and record purchase
    DB-->>API: Commit
    alt Confirmation arrives
        API-->>UI: Return receipt
    else Connection drops after commit
        UI->>API: Look up receipt using original retry key
        API->>DB: Find the signed-in buyer's booking
        API-->>UI: Return the same receipt
    end
```

Two buyers competing for the final seat can produce only one successful booking. Before showtime, the buyer can cancel once to restore seats and refund the amount paid. A waitlisted attendee receives an availability notification and can return to book. [Concurrency tests](tests/durability.test.ts) · [Receipt recovery journey](e2e/journeys.spec.ts) · [Data model and payment scenarios](docs/technical-guide.md#data-model)

## API

The REST API is rooted at `/api`. Registration and login return a bearer token and set the session cookie used by the browser. The authenticated account determines which bookings, events and organization reports it can see.

| Task | Endpoint |
| --- | --- |
| Register or sign in | `POST /api/auth/register` · `POST /api/auth/login` |
| Browse and filter upcoming shows | `GET /api/events` · `GET /api/events/search` |
| Price and book tickets | `POST /api/events/:id/quote` · `POST /api/events/:id/book` |
| View or cancel a booking | `GET /api/bookings/me` · `POST /api/bookings/:id/cancel` |
| Manage platform inventory as admin | `POST /api/events` · `PUT /api/events/:id` · `DELETE /api/events/:id` · `POST /api/events/:id/add-seats` |
| Investigate organization sales | `GET /api/workspace/report` |

The full reference includes request examples, required roles, error responses, checkout retries, guest check-in and event duplication. [REST API reference](docs/api.md)

## Local assistant

**Ask Encore** answers questions using the catalog, venue guides, the signed-in attendee’s receipts and authorized organizer reports. Try **“music events near me”** as an attendee or **“Why were net sales lower this week?”** as an owner.

The preferred model is **Qwen2.5 3B Instruct**. Start Ollama locally. If the model is missing, run `ollama pull qwen2.5:3b` and reopen Ask Encore. Express calls Ollama on loopback, validates the proposed filters and calculates results from SQLite. The model never selects the caller’s organization. The UI also offers **Use instant search and lookup**. An optional browser model is available for CPU-only use. [Setup, fallback modes and measured performance](docs/technical-guide.md#assistant-runtimes-and-evaluation)

## Configuration and operations

| Task | Where to start |
| --- | --- |
| Run the compiled app or configure a deployment | [Build, environment variables and hosting](docs/technical-guide.md#configuration-and-hosting) |
| Reproduce the seeded season or understand table relationships | [Data model and seed](docs/technical-guide.md#data-model) |
| Back up, restore or upgrade SQLite | [Database operations](docs/technical-guide.md#backup-restore-and-restart) |
| Interpret net collections, refunds, sell-through or check-in rates | [Reporting definitions](docs/technical-guide.md#reporting-definitions) |
| Diagnose a port conflict, map failure or unavailable model | [Troubleshooting](docs/technical-guide.md#troubleshooting) |

**Operating limits.** Encore Pay simulates authorization and settlement locally. Account verification and recovery use a local development mailbox. The supported deployment layout uses one persistent database host. Map tiles and external directions require a network connection. [Venue maps and attribution](docs/technical-guide.md#venue-maps)

## Testing and verification

```sh
npm run format:check
npx playwright install chromium
npm run report
```

`npm run report` type-checks and builds the app, runs server tests with coverage gates, then runs Playwright against the compiled app and an isolated database. For a quicker backend check, run `npm test`. CI runs the verification workflow on pushes and pull requests. [GitHub Actions workflow](.github/workflows/verify.yml)

| Recorded verification | Result |
| --- | --- |
| API and persistence | 33 tests passed |
| Browser journeys | 18 passed, including mobile, keyboard, accessibility and recovery after a lost response |
| Server coverage | 96.12% lines · 88.66% branches · 92.79% functions |
| Assistant evaluation | 10/10 lookup-only cases · 13/13 with local Qwen |

The committed test report records the 12 December 2026 run at `bd55a0b` and lists individual cases, environment and per-module coverage. The model evaluation is a separate run. [Test report](docs/test-report.md) · [Model evaluation](scripts/evaluate.ts)

## Repository layout

```text
web/         React SPA, styles, fonts integration and local artwork
server/      Express routes, domain logic, schema, migrations and seed
shared/      TypeScript contracts shared by the UI and API
tests/       API, persistence, access-control and concurrency tests
e2e/         Playwright browser journeys
scripts/     Dev launcher, seeding, backup, evaluation and reporting
docs/        API reference, technical guide, screenshots and test report
prompts/     Saved Codex conversations and retrospective master prompts
.github/     Continuous integration workflow
```

## Assessment requirements and evidence

| Assessment area | Evidence to inspect |
| --- | --- |
| Persistent API, registration and token authentication | [Authentication tests](tests/auth.test.ts) · [Upgrade and restore test](tests/upgrade.test.ts) |
| Unique event codes, filters and administrator-only inventory changes | [Catalog tests](tests/events.test.ts) · [Admin browser journey](e2e/journeys.spec.ts) |
| Purchase-time price, seat limits, booking ownership and cancellation | [Booking rules](tests/bookings.test.ts) · [Final-seat race](tests/durability.test.ts) |
| Responsive attendee and organizer experiences | [Screenshots](docs/screenshots/) · [Workspace journeys](e2e/workspaces.spec.ts) · [Accessibility checks](e2e/accessibility.spec.ts) |
| Test-first history and transparent AI usage | [Commit history](https://github.com/Arpit-Shukla-20233080/Encore---Event-Ticket-Booking-System/commits/main/) · [Conversation archive](prompts/README.md) |

For a concrete TDD example, `git show 7ee2c38` shows the failing last-seat checkout journey. Commit `6bb44a7` specifies the buyer-scoped receipt lookup, and `f882d0c` implements recovery. Reviewers can also restore the full history from a [Git bundle](docs/technical-guide.md#submission-bundle).

## My AI Usage

**Arpit Shukla** supplied the assessment, directed the product and tested it locally. His report that nearby music search failed provided a reproducible case. His later feedback led to a locally installed 3B model and distinct attendee and organizer navigation with a shared theme.

**OpenAI Codex** helped design the schema, write tests and implementations, build the interface, verify behavior and prepare documentation. OpenAI’s image generation tool produced the concert hero. Assisted commits credit Codex as co-author alongside Arpit’s Git identity. The archive preserves the conversations, and the prompt guide explains the decisions retrospectively. [Original conversations](prompts/README.md) · [Master prompt guide](prompts/MASTER-PROMPTS.md) · [Artwork provenance](docs/artwork.md)

One lesson came from checkout. A successful server transaction could still leave the buyer looking at a failed screen. Reproducing the lost response in a real browser exposed the missing receipt-recovery step. The regression test now follows the buyer all the way back to their ticket.

## Contributing and licensing

For a bug report, include the workspace, demo role, reproduction steps and observed result. For a behavior change, add a failing case in `tests/` or `e2e/`, implement the change, then run the verification commands above. [Project issues](https://github.com/Arpit-Shukla-20233080/Encore---Event-Ticket-Booking-System/issues)

Project licensing is currently unspecified. Model weights, maps, fonts and icons have their own upstream terms. [Model references](docs/technical-guide.md#assistant-runtimes-and-evaluation) · [Map attribution](docs/technical-guide.md#venue-maps) · [Artwork and UI assets](docs/artwork.md)
