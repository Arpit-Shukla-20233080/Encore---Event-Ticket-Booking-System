<div align="center">

# 🎟️ ENCORE

**Full-Stack Event Ticketing & Organizer Analytics Platform for Bengaluru**

[Open the live ticket-booking demo](https://arpit-shukla-20233080.github.io/Encore---Event-Ticket-Booking-System/)

Choose **Attendee** to book tickets or **Organizer** to explore sales. The GitHub Pages demo saves changes in your browser and simulates every payment.

In **Ask Encore**, try **music event today**. Dates use Bengaluru time. Instant lookup works immediately. On a WebGPU-capable device, clear **Use instant search and lookup** to run Qwen2.5 3B in the browser. Its first use downloads about 2 GB.

React · TypeScript · Express · Built-in Node SQLite · Idempotent Checkout · Multi-Org Studio · Local Qwen2.5 Assistant · Playwright E2E

![Node.js 24.12+](https://img.shields.io/badge/Node.js-24.12%2B-417E38)
![React 19](https://img.shields.io/badge/React-19-087EA4)
![TypeScript 5.9](https://img.shields.io/badge/TypeScript-5.9-3178C6)
![Express 5](https://img.shields.io/badge/Express-5-444444)
![SQLite via node:sqlite](https://img.shields.io/badge/SQLite-node%3Asqlite-0F6089)
![Playwright E2E](https://img.shields.io/badge/Playwright-E2E-276D38)
[![Verify Encore CI](https://img.shields.io/github/actions/workflow/status/Arpit-Shukla-20233080/Encore---Event-Ticket-Booking-System/verify.yml?branch=main&label=CI)](https://github.com/Arpit-Shukla-20233080/Encore---Event-Ticket-Booking-System/actions/workflows/verify.yml)

[Quickstart](#-quickstart) · [Architecture](#-system-architecture) · [Core Flows](#%EF%B8%8F-core-engineering--flows) · [Walkthrough](#-five-minute-evaluator-walkthrough) · [API](#-api-reference) · [Verification](#-verification-coverage--evaluation) · [Assessment Evidence](#-assessment-evidence--ai-usage)

![Encore attendee storefront showing the featured concert, search filters and Bengaluru lineup](docs/screenshots/discover.jpg)

_The Bengaluru storefront opens on the upcoming lineup. Each event leads to a venue guide and ticket checkout._

</div>

## 📑 Table of Contents

- [Overview](#-overview)
- [Feature Highlights](#-feature-highlights)
- [Quickstart](#-quickstart)
- [System Architecture](#-system-architecture)
- [Core Engineering & Flows](#%EF%B8%8F-core-engineering--flows)
- [Five-Minute Evaluator Walkthrough](#-five-minute-evaluator-walkthrough)
- [API Reference](#-api-reference)
- [Verification, Coverage & Evaluation](#-verification-coverage--evaluation)
- [Configuration & Operations](#-configuration--operations)
- [Project Structure](#-project-structure)
- [Troubleshooting](#-troubleshooting)
- [Assumptions & Limitations](#-assumptions--limitations)
- [Assessment Evidence & AI Usage](#-assessment-evidence--ai-usage)
- [Contributing & Licensing](#-contributing--licensing)

## 🌍 Overview

**The problem.** A lost connection can hide a successful payment, and two buyers can see the same last seat. When weekly collections fall, an organizer needs to trace the change to individual performances, sales and refunds.

**What Encore does.** Arpit Shukla built Encore for the **Incubyte Event Ticket Booking System** assessment.

- Find Bengaluru shows by date, price, category or neighborhood and check how to reach the venue.
- Pay a quoted price and recover the original receipt if the connection drops after checkout.
- Join a sold-out show's waitlist and receive an alert when a cancellation releases seats.
- Run inventory, staffing and sales reports for each organization in its own Studio workspace.
- Ask Encore about shows, venue access, personal bookings or authorized sales figures.

### Design principles

| Principle               | How it shows up                                                                         |
| ----------------------- | --------------------------------------------------------------------------------------- |
| Transactional integrity | A conditional seat debit, booking and captured payment commit together in SQLite.       |
| Idempotent recovery     | A retry key belongs to one buyer. Replaying a settled checkout returns its receipt.     |
| Server-enforced tenancy | The API resolves membership and event assignments from the signed-in account.           |
| Self-contained demo     | Seed data, test payments and instant assistant lookup run locally with Node and SQLite. |
| Test-first development  | Failing browser and API commits document the lost-receipt case before its fix.          |

### At a glance

| Metric               | Value                                                                  |
| -------------------- | ---------------------------------------------------------------------- |
| Seeded catalog       | 36 upcoming shows · 60 past performances · 12 venues · 2 organizations |
| Verified runtime     | Node.js 24.12.0 with built-in SQLite                                   |
| Recorded test suite  | 33 API and persistence tests · 18 Playwright journeys                  |
| Server coverage      | 96.12% lines · 88.66% branches · 92.79% functions                      |
| Assistant evaluation | 10/10 instant lookup · 13/13 local Qwen2.5 3B                          |

## ✨ Feature Highlights

| Area                         | Capability                                                                                                                          |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Attendee Discovery           | Combine filters, inspect step-free entrances on the venue map, save events and get picks within a budget.                           |
| Checkout & Recovery          | Preview a coupon, retry a declined test payment and recover a receipt even after the final seat sells.                              |
| Waitlist & Cancellations     | Cancel before showtime for a simulated refund. Waitlisted buyers see current availability and can book released seats.              |
| Organizer Studio & Analytics | Manage a team, offers and drafts. Compare periods, select a performance and export its ledger.                                      |
| Door Staff & Admin           | Staff search assigned guest lists and check in a booking's whole party once. Platform admins manage inventory across organizations. |
| Ask Encore (Local AI)        | Use a question to look up catalog matches, directions, personal receipts or sales figures with linked evidence.                     |
| Engineering & Accessibility  | File-backed persistence, keyboard-operable checkout, mobile journeys and automated axe WCAG A/AA checks.                            |

<a name="run-the-demo"></a>

## 🚀 Quickstart

Use **Node.js 24.12 or newer in the 24.x line** and npm. This runtime includes SQLite. The default demo runs without a model download.

```bash
git clone https://github.com/Arpit-Shukla-20233080/Encore---Event-Ticket-Booking-System.git encore
cd encore
npm ci
npm run dev
```

Vite serves the UI on **5173** and proxies `/api` to Express on **3001**. First launch creates and seeds `data/encore.sqlite`. Subsequent launches reopen it. [Attendee storefront](http://127.0.0.1:5173) · [Organizer Studio](http://127.0.0.1:5173/#organizer)

From a second terminal, check the API and its database connection. [Health endpoint](http://127.0.0.1:3001/api/health)

```bash
curl -fsS http://127.0.0.1:3001/api/health
# {"status":"ok"}
```

### Demo Accounts

Choose **Attendee**, **Organizer** or a role from **Organization workspace** on the sign-in screen. New registrations start as attendees.

| Role                      | Email                | Password           | What to try                                              |
| ------------------------- | -------------------- | ------------------ | -------------------------------------------------------- |
| Attendee                  | `guest@encore.test`  | `EncoreLocal2026!` | Buy tickets and inspect **My bookings**.                 |
| District Stage owner      | `owner@encore.test`  | `EncoreLocal2026!` | Trace the weekly change in collections.                  |
| City Commons owner        | `second@encore.test` | `EncoreLocal2026!` | Inspect the second organization's events and guests.     |
| District Stage door staff | `staff@encore.test`  | `EncoreLocal2026!` | Find a guest and admit their party at an assigned event. |
| Platform administrator    | `admin@encore.test`  | `EncoreLocal2026!` | Create, edit, replenish and archive inventory.           |

<a name="architecture"></a>

## 🧱 System Architecture

```mermaid
flowchart LR
    accTitle: Encore runtime architecture
    accDescr: Both browser workspaces use one Express API. The server scopes each operation, reads and writes SQLite, and can ask local Ollama to interpret a question.
    UI["Browser<br/>React · Vite · Leaflet"] --> API["Express HTTP API<br/>Zod · sessions · role checks"]
    API --> Services["Domain services<br/>Bookings · Commerce · Reports · Ask Encore"]
    Services --> DB[("SQLite<br/>data/encore.sqlite")]
    Services -.->|Interpret a question| Ollama["Optional local Ollama<br/>qwen2.5:3b · 127.0.0.1"]
    UI -.->|Venue map tiles| Tiles["OpenStreetMap"]
```

| Layer                   | Responsibilities                                                                                           | Source                                                                                                                            |
| ----------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Browser                 | Render attendee discovery and Organizer Studio, persist a pending checkout in the tab, display venue maps. | [React UI](web/src/) · [Checkout](web/src/Checkout.tsx) · [Map](web/src/Map.tsx)                                                  |
| HTTP and access control | Validate JSON, resolve sessions, check roles and enforce organization and event scope.                     | [Express app](server/app.ts) · [Sessions](server/auth.ts) · [Access rules](server/scope.ts)                                       |
| Domain services         | Allocate seats, settle quotes, attribute refunds and answer read-only questions.                           | [Bookings](server/bookings.ts) · [Commerce](server/commerce.ts) · [Reports](server/reports.ts) · [Assistant](server/assistant.ts) |
| Persistence             | Manage transactions, apply migrations and seed the Bengaluru season.                                       | [Store](server/store.ts) · [Migrations](server/migrations.ts) · [Season](server/season.ts)                                        |
| Shared contracts        | Define the event, quote, booking and payment shapes used by the UI and API.                                | [TypeScript contracts](shared/contracts.ts)                                                                                       |

## ⚙️ Core Engineering & Flows

### Authentication & Multi-Tenant Access Control

Passwords use salted `scrypt` hashes. Sign-in issues a revocable seven-day session via an HTTP-only, same-site cookie and returns a bearer token for API clients. SQLite stores the token digest. On each protected request, Express resolves the current account and its membership. Owners can manage their organization's events, door staff can admit guests at assigned events, and receipt lookups include the buyer's user ID. [Session implementation](server/auth.ts) · [Cross-organization permission tests](tests/workspace.test.ts)

### Idempotent Checkout, Concurrency & Receipt Recovery

A quote records the buyer, event, quantity, unit price and discount. It expires after 15 minutes or at showtime, whichever comes first. The tab saves the quote and a buyer-specific retry key before submitting payment.

```mermaid
sequenceDiagram
    accTitle: Recovering a paid booking after a lost response
    accDescr: A buyer pays with a quote and retry key. After SQLite commits, a lost response can be recovered by reading the buyer's receipt or replaying the same request.
    participant UI as Attendee browser
    participant API as Express
    participant DB as SQLite
    UI->>API: Quote two seats with a coupon
    API->>DB: Store priced quote and expiry
    API-->>UI: Quote ID and amount due
    UI->>UI: Save quote and retry key in this tab
    UI->>API: Book with quote, instrument and retry key
    API->>DB: Recheck quote, debit seats, record booking and payment
    DB-->>API: Commit
    API--xUI: 201 receipt lost in transit
    alt Check booking status or reload
        UI->>API: GET /api/bookings/checkout/:key
    else Replay the payment request
        UI->>API: POST same booking with the same key
    end
    API->>DB: Find existing booking for buyer and key
    API-->>UI: 200 with original booking ID and payment reference
```

Settlement runs inside `BEGIN IMMEDIATE`. The debit succeeds only when `seatsAvailable >= tickets`, so two buyers racing for the final seat yield one booking. A replay finds the committed booking before checking inventory again. Before showtime, the buyer can cancel once. The same transaction restores seats, marks the payment refunded and creates availability notifications for the waitlist. The first successful checkout claims the released seats. [Concurrency tests](tests/durability.test.ts) · [Receipt recovery journey](e2e/journeys.spec.ts) · [Data model and payment scenarios](docs/technical-guide.md#data-model)

### Organizer Reporting & Period Attribution

Studio defaults to the last seven Bengaluru calendar dates, including today. It reads that period and the preceding seven days in one SQLite snapshot. API money values in reports are integer paise. Studio presents them in rupees.

| Metric          | Calculation                                                     | Which period gets the activity?                                                       |
| --------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Net collections | Captured payments − posted refunds                              | Each payment counts on its booking date. Each refund counts on its cancellation date. |
| Refunds         | Sum of the captured amounts returned                            | A December cancellation of a November purchase counts in December.                    |
| Sell-through    | 100 × confirmed tickets ÷ (confirmed tickets + remaining seats) | Performances starting within the selected dates.                                      |
| Check-in rate   | 100 × admitted tickets ÷ confirmed tickets                      | The same set of performances, counting every ticket in an admitted party.             |

Select an event under **What changed net collections?**, then a metric and **Ledger period**. **Export filtered CSV** downloads the displayed transactions or, for the two rates, the capacity and admissions rows. [Reporting definitions](docs/technical-guide.md#reporting-definitions)

<a name="local-assistant"></a>

### Local Assistant (Ask Encore)

Ask _“music events near me”_ as an attendee or _“Why were net sales lower this week?”_ as an owner. With `qwen2.5:3b` installed, Express calls Ollama at `127.0.0.1:11434`. It validates the proposed tool and filters, then runs a deterministic lookup against SQLite. The session determines whose receipts or sales appear in the answer.

**Use instant search and lookup** runs without inference. If Ollama is unavailable, the UI can also use locally installed SmolLM2-360M weights in a CPU browser worker. Install those optional weights with `npm run model:setup`. [Assistant runtimes and evaluation](docs/technical-guide.md#assistant-runtimes-and-evaluation)

<a name="five-minute-walkthrough"></a>

## 🧭 Five-Minute Evaluator Walkthrough

| Attendee Discovery                                                                                | Organizer Studio                                                                                              |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| ![Attendee storefront with the Bengaluru lineup and event filters](docs/screenshots/discover.jpg) | ![Platform admin sales overview showing booking activity and event sell-through](docs/screenshots/studio.jpg) |

1. **Find the venue.** Enter as **Attendee** and search for **The Jazz Assembly**. Open **Venue map**, select **Windmills, Whitefield** and check the entrance and transit guidance.
2. **Buy two tickets.** Select two ₹750 seats and apply `ENCORE10`. The ₹1,500 subtotal becomes ₹1,350. In **Encore Pay**, approve **Decline test card**, then retry with **UPI**. Open **My bookings** and check the payment reference and calendar download.
3. **Reconcile the week.** Sign out and enter as the **District Stage** owner. On the seed date, untouched seven-day net collections fall from **₹60,950 to ₹33,675**, while refunds rise from **₹3,800 to ₹8,650**. If step 2 is your only change, current net reads **₹35,025** (₹33,675 + ₹1,350). Refunds still read ₹8,650.
4. **Trace the change.** Select **The Last Postcard · City After Dark at JP Nagar**. Its net fell from ₹6,600 to ₹0. Choose **Net collections → Previous period** to see and export its sales. For a posted refund, use the **Event** selector to choose **The Last Postcard · Open House at Central Bengaluru**, then **Refunds → Current period** (₹1,650). Sign out and select **City Commons · Owner**. Those District Stage events disappear from the Studio event selector.
5. **Try a return visit.** As the attendee, set interests and a budget under **For you**, then inspect **Trending this week** for recent confirmed purchases. As an owner, open **Event drafts**, duplicate a performance, and publish it with a new future date and capacity.

[Payment screen](docs/screenshots/gateway.jpg) · [Refund drill-down](docs/screenshots/sales-report.jpg) · [Guest list](docs/screenshots/guest-list.jpg) · [Mobile discovery](docs/screenshots/discover-mobile.jpg) · [Personalized discovery](docs/screenshots/personalized.jpg) · [Draft publication journey](e2e/extension.spec.ts)

<a name="api"></a>

## 📡 API Reference

Paths below include the `/api` prefix. Protected routes accept the session cookie or `Authorization: Bearer <token>`.

| Method       | Endpoint                                           | Auth / Role                 | Purpose                                                                             |
| ------------ | -------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------- |
| GET          | `/api/health`                                      | Public                      | Check the database connection.                                                      |
| POST         | `/api/auth/register` · `/api/auth/login`           | Public                      | Register an attendee or sign in. Receive `{user,token}` and a session cookie.       |
| GET · POST   | `/api/auth/me` · `/api/auth/logout`                | Signed in                   | Read the current user (GET) or revoke the session (POST).                           |
| GET          | `/api/events` · `/api/events/search`               | Signed in                   | List upcoming shows or filter by name, venue, category, dates and price.            |
| POST         | `/api/events/:id/quote`                            | Signed in                   | Price a quantity and optional coupon. Returns `201` with the amount due and expiry. |
| POST         | `/api/events/:id/book`                             | Signed in                   | Book seats. A new receipt returns `201`. A matching replay returns `200`.           |
| GET          | `/api/bookings/me` · `/api/bookings/checkout/:key` | Buyer                       | List own bookings or recover one by retry key.                                      |
| POST         | `/api/bookings/:id/cancel`                         | Booking owner               | Cancel before showtime and restore seats.                                           |
| GET          | `/api/admin/events`                                | Platform admin              | Inspect all unarchived inventory, including past performances.                      |
| POST         | `/api/events` · `/api/events/:id/add-seats`        | Platform admin              | Create an event or increase available seats.                                        |
| PUT · DELETE | `/api/events/:id`                                  | Platform admin              | Edit event details or archive an eligible event.                                    |
| GET          | `/api/workspace/report`                            | Org owner or platform admin | Compare periods with optional `from`, `to` and `eventId` filters.                   |

### Try a checkout and report

Run these four requests in one Bash session against a fresh local demo. The District Stage owner can make a purchase and inspect the resulting report with the same session. Keep the quote and retry key to replay the booking command.

```bash
api=http://127.0.0.1:3001/api
event="$api/events/encore-JAZZ-01"

# 1. Sign in and keep the bearer token in this shell.
token=$(curl -fsS "$api/auth/login" -H 'Content-Type: application/json' \
  -d '{"email":"owner@encore.test","password":"EncoreLocal2026!"}' \
  | node -p 'JSON.parse(require("node:fs").readFileSync(0)).token')
auth="Authorization: Bearer $token"

# 2. Quote two Jazz Assembly tickets with the 10% coupon.
quote=$(curl -fsS "$event/quote" -H "$auth" -H 'Content-Type: application/json' \
  -d '{"tickets":2,"coupon":"ENCORE10"}' \
  | node -p 'JSON.parse(require("node:fs").readFileSync(0)).id')

# 3. Generate one key for this purchase, then book against the quote.
key=$(node -p 'crypto.randomUUID()')
curl -fsS "$event/book" -H "$auth" -H 'Content-Type: application/json' \
  -H "Idempotency-Key: $key" \
  -d "{\"tickets\":2,\"quoteId\":\"$quote\",\"instrument\":\"test_upi\"}"

# 4. Read the report filtered to the same event. Monetary fields are in paise.
curl -fsS -H "$auth" "$api/workspace/report?eventId=encore-JAZZ-01"
```

**Booking receipt (abridged).** `totalPrice` is the ticket value at purchase. `payment.amount` is the amount collected after the coupon. Both fields use rupees. [Response contract](shared/contracts.ts)

```json
{
  "tickets": 2,
  "unitPrice": 750,
  "totalPrice": 1500,
  "status": "confirmed",
  "payment": {
    "instrument": "test_upi",
    "amount": 1350,
    "discount": 150,
    "coupon": "ENCORE10",
    "status": "captured"
  }
}
```

### Error codes

| Status | When                                                                                                                  |
| ------ | --------------------------------------------------------------------------------------------------------------------- |
| `400`  | Invalid JSON, fields, ticket quantity or date range. Validation errors include field details.                         |
| `401`  | Invalid credentials or a missing, expired or revoked session.                                                         |
| `402`  | A simulated payment is declined.                                                                                      |
| `403`  | The role lacks permission, a buyer tries to cancel another buyer's booking, or a cross-site mutation is blocked.      |
| `404`  | Unknown receipt key for this buyer, missing resource or event outside the owner's workspace.                          |
| `408`  | The simulated bank times out.                                                                                         |
| `409`  | Insufficient seats, a changed or expired quote, a conflicting retry key, duplicate event code or repeat cancellation. |
| `410`  | A verification or password-reset link expired or was already consumed.                                                |
| `413`  | The JSON body exceeds 16 KB.                                                                                          |
| `429`  | The registration/login rate limit is exceeded.                                                                        |

See request fields, search filters, check-in, draft publication and additional workspace routes in the [full REST API reference](docs/api.md).

<a name="testing-and-verification"></a>

## 📈 Verification, Coverage & Evaluation

```bash
npm run format:check
npx playwright install chromium
npm run report
```

`npm run report` type-checks and builds the app, runs server tests with coverage gates, exercises the compiled app with Playwright against an isolated database, and writes the test report. Run the API and persistence suite on its own with the following command.

```bash
npm test
```

### Recorded Verification

The committed report records **12 Dec 2026** at [`bd55a0b`](https://github.com/Arpit-Shukla-20233080/Encore---Event-Ticket-Booking-System/commit/bd55a0b96a943289331005aa2d1b658ac627ac2e), using Node 24.12.0, SQLite 3.50.4 and Playwright with Chrome on Windows x64.

| Suite                                | Result                                            | Notes                                                                                                      |
| ------------------------------------ | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| API and persistence                  | 33/33 passed                                      | Includes receipt ownership, durable stock, independent writers and database upgrades.                      |
| Playwright E2E                       | 18/18 passed                                      | Includes mobile, keyboard navigation, axe checks and recovery after a dropped response.                    |
| Server coverage                      | 96.12% lines · 88.66% branches · 92.79% functions | Report gates are 90% for lines and 85% for branches.                                                       |
| Assistant evaluation (separate runs) | 10/10 instant lookup · 13/13 local Qwen2.5 3B     | After building, use `npm run evaluate` for lookup or `npm run evaluate -- --model` for an installed model. |

[Test report](docs/test-report.md) · [Model evaluation runner](scripts/evaluate.ts) · [Model measurements](docs/technical-guide.md#recorded-measurements) · [GitHub Actions workflow](.github/workflows/verify.yml)

<a name="configuration-and-operations"></a>

## 🔧 Configuration & Operations

| Setting                                     | Default or effect                                                                                                      |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `HOST` · `PORT`                             | Express defaults to `127.0.0.1:3001`. Vite's proxy reads `PORT`.                                                       |
| `DATABASE_PATH`                             | Defaults to `data/encore.sqlite` relative to the working directory.                                                    |
| `ENCORE_DEMO`                               | `npm run dev` sets this to `1` for the API, enabling seed data, demo accounts and the local mailbox on loopback.       |
| `ENCORE_REFERENCE_DATE`                     | `YYYY-MM-DD` anchors a new seed. Defaults to the current Bengaluru date. The server clock governs booking eligibility. |
| `NODE_ENV`                                  | `production` enables secure cookies and rejects a demo-seeded database at startup.                                     |
| `ADMIN_EMAIL` · `ADMIN_PASSWORD`            | `npm run seed -- --admin` provisions a new platform admin. The password must be 12–128 characters.                     |
| `ENCORE_MODEL`                              | Optional path to browser GGUF weights. Defaults to `.cache/SmolLM2-360M-Instruct-Q4_K_M.gguf`.                         |
| `PLAYWRIGHT_CHANNEL` · `ENCORE_SCREENSHOTS` | `chrome` selects installed Chrome for browser runs. Set `ENCORE_SCREENSHOTS=1` to refresh the journey screenshots.     |

| Operation                                            | Guide                                                                             |
| ---------------------------------------------------- | --------------------------------------------------------------------------------- |
| Serve the built UI and API from one Express process  | [Deployment and hosting](docs/technical-guide.md#configuration-and-hosting)       |
| Reproduce the season and inspect table relationships | [Data model and seed](docs/technical-guide.md#data-model)                         |
| Back up SQLite, validate a restore and restart       | [Database backup and restore](docs/technical-guide.md#backup-restore-and-restart) |
| Reconcile a period or inspect a zero baseline        | [Reporting definitions](docs/technical-guide.md#reporting-definitions)            |
| Diagnose a startup, map or model issue               | [Troubleshooting guide](docs/technical-guide.md#troubleshooting)                  |

<a name="repository-layout"></a>

## 📂 Project Structure

```text
encore/
|-- web/       # React storefront, Organizer Studio, styles and local artwork
|-- server/    # Express routes, domain logic, schema, migrations and seed
|-- shared/    # TypeScript contracts used by the browser and API
|-- tests/     # API, persistence, access-control and concurrency tests
|-- e2e/       # Playwright browser journeys
|-- scripts/   # Dev launcher, database operations, evaluation and reporting
|-- docs/      # API reference, technical guide, screenshots and test report
|-- prompts/   # Original Codex conversations and retrospective prompt guide
`-- .github/   # Continuous integration workflow
```

## 🧰 Troubleshooting

| Symptom                                            | Cause & Fix                                                                                                                       |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Startup fails on `node:sqlite` or TypeScript files | Check `node --version`. Switch to Node 24.12+ in the 24.x line, run `npm ci` and restart.                                         |
| Vite or Express reports a port conflict            | Free port 5173 for Vite. If 3001 is occupied, set `PORT` to a free port before `npm run dev` so Express and the Vite proxy agree. |
| Ask Encore opens in instant lookup                 | Inspect `/api/config`. Start Ollama on loopback, run `ollama pull qwen2.5:3b` if the tag is missing, and reopen the assistant.    |
| Playwright cannot find a browser                   | Run `npx playwright install chromium`, or set `PLAYWRIGHT_CHANNEL=chrome` for installed Chrome.                                   |
| Venue map tiles are blank offline                  | Use the venue selector for the locally stored address, transit and entrance details. Restore connectivity to load the basemap.    |

## 📌 Assumptions & Limitations

- Encore Pay simulates authorization, settlement and refunds with test instruments. No real money moves.
- Verification and password recovery deliver single-use links to the local development mailbox, visible to anyone with access to the demo.
- The supported deployment uses one host with a persistent SQLite file.
- Leaflet map tiles and external directions need network access. Venue listings and guides remain available locally. [Venue maps and attribution](docs/technical-guide.md#venue-maps)

<a name="assessment-requirements-and-evidence"></a>

## 🎯 Assessment Evidence & AI Usage

### Assessment Requirements Matrix

| Assessment area                                                                               | Evidence to inspect                                                                                                                                       |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Persistent REST API, registration and token authentication                                    | [Authentication tests](tests/auth.test.ts) · [Upgrade and restore test](tests/upgrade.test.ts)                                                            |
| Unique event codes, combined search filters and administrator-only platform inventory changes | [Catalog tests](tests/events.test.ts) · [Admin browser journey](e2e/journeys.spec.ts)                                                                     |
| Purchase-time price, seat limits, booking ownership and cancellation                          | [Booking rules](tests/bookings.test.ts) · [Final-seat race](tests/durability.test.ts)                                                                     |
| Responsive attendee and organizer experiences                                                 | [Screenshots](docs/screenshots/) · [Workspace journeys](e2e/workspaces.spec.ts) · [Accessibility checks](e2e/accessibility.spec.ts)                       |
| Test-first history and transparent AI usage                                                   | [Commit history](https://github.com/Arpit-Shukla-20233080/Encore---Event-Ticket-Booking-System/commits/main/) · [Conversation archive](prompts/README.md) |

### TDD Commit Proof

| Commit                                                                                                                                     | What the diff shows                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| [`7ee2c38`](https://github.com/Arpit-Shukla-20233080/Encore---Event-Ticket-Booking-System/commit/7ee2c38e17a5795eac8e51cacd747d749bcc93b8) | **Red.** Playwright drops the response after the API commits the last seat. The browser fails to recover the receipt. |
| [`6bb44a7`](https://github.com/Arpit-Shukla-20233080/Encore---Event-Ticket-Booking-System/commit/6bb44a7b023be10a0c73443fe915e6d106e15dfe) | **Red.** An API test specifies read-only receipt lookup using the signed-in buyer and original checkout key.          |
| [`f882d0c`](https://github.com/Arpit-Shukla-20233080/Encore---Event-Ticket-Booking-System/commit/f882d0ce5d22dff8afb94499b962176f00d28777) | **Green.** Express finds the buyer's booking and the browser recovers it after inventory reaches zero.                |

Use `git show 7ee2c38` to inspect the first failing test locally. The submission also supports restoring the full history from a [Git bundle](docs/technical-guide.md#submission-bundle).

### My AI Usage

**Arpit Shukla** supplied the assessment, directed the product and tested it locally. His report that nearby music search failed supplied the regression case for that lookup. His later feedback led to a locally installed 3B model and separate attendee and organizer navigation with a shared theme.

**OpenAI Codex** helped design the schema, write tests and implementations, build the interface, verify behavior and prepare documentation. Assisted commits carry Arpit's Git author identity and a Codex co-author trailer. OpenAI's image generation tool produced the concert hero. The archive preserves the original conversations, and the master guide explains the decisions retrospectively. [Original conversations](prompts/README.md) · [Master prompt guide](prompts/MASTER-PROMPTS.md) · [Artwork provenance](docs/artwork.md)

**What checkout taught us.** A passing transaction test still left a buyer staring at a failed checkout after paying for the last seat. Dropping the success response in a real browser exposed that gap. The regression test now ends when the buyer can open the original receipt.

<a name="contributing-and-licensing"></a>

## 🤝 Contributing & Licensing

For a bug report, include the workspace, demo role, reproduction steps, expected result and observed result. For a behavior change, start with a failing test in `tests/` or `e2e/`, implement the change, and run the verification commands. Include the regression case and results in the pull request. [Project issues](https://github.com/Arpit-Shukla-20233080/Encore---Event-Ticket-Booking-System/issues)

Project licensing is currently unspecified. Model weights, maps, fonts and icons have their own upstream terms. [Model references](docs/technical-guide.md#assistant-runtimes-and-evaluation) · [Map attribution](docs/technical-guide.md#venue-maps) · [Artwork and UI assets](docs/artwork.md)
