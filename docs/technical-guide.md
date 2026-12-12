# Encore technical guide

Use this reference when operating a demo, investigating a number in Studio or verifying how a failure is handled. Start with the [project README](../README.md) for installation and the two-role walkthrough.

[Configuration](#configuration-and-hosting) · [Data model](#data-model) · [Recovery](#backup-restore-and-restart) · [Reporting](#reporting-definitions) · [Ask Encore](#assistant-runtimes-and-evaluation) · [Troubleshooting](#troubleshooting)

## Configuration and hosting

`npm run dev` starts both development processes. Vite forwards API requests to Express. The compiled application runs as a single Express process serving both `dist/` and `/api`.

| Variable | Default or purpose |
| --- | --- |
| `HOST` / `PORT` | Express binds to `127.0.0.1:3001`. Vite uses a fixed frontend port of 5173 and reads `PORT` for its API proxy. |
| `DATABASE_PATH` | SQLite file path, default `data/encore.sqlite` relative to the project root. The server creates its parent directory. |
| `ENCORE_DEMO` | `1` enables local demo accounts, seed data and the development mailbox on a loopback listener. The development launcher sets this for the API. |
| `ENCORE_REFERENCE_DATE` | `YYYY-MM-DD` anchors a new seed. Defaults to the current Bengaluru date. Booking and cancellation cutoffs use the server clock. |
| `NODE_ENV` | `production` enables secure cookies. Production startup rejects a demo-seeded database. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Used by `npm run seed -- --admin` to provision a platform administrator. Supply a new account email and a password of 12–128 characters. |
| `ENCORE_MODEL` | Optional path to the browser model weights. The default is the verified GGUF file under `.cache/`. |
| `PLAYWRIGHT_CHANNEL` / `ENCORE_SCREENSHOTS` | Set the channel to `chrome` to use installed Chrome for browser tests. Set screenshots to `1` to refresh the test-captured images. |

**Run the production build locally with demo data.** From a POSIX shell, run `npm run build` followed by `ENCORE_DEMO=1 npm start`. In PowerShell use the following commands, then open [the compiled app](http://127.0.0.1:3001).

```powershell
npm run build
$env:ENCORE_DEMO = '1'
npm start
```

**Host a separate installation.** Build once, point `DATABASE_PATH` at a fresh persistent volume and set `NODE_ENV=production`. Supply `ADMIN_EMAIL` and `ADMIN_PASSWORD` through the environment when running the admin provisioning command. Start the app behind HTTPS with the intended `HOST` and `PORT`. SQLite assumes a single database host. Hosted email delivery and live payment processing would need separate integrations. [Server entry point](../server/main.ts) · [Database and seed setup](../server/bootstrap.ts)

## Data model

SQLite enables foreign keys and write-ahead logging. The diagram shows the relationships involved in workspace permissions, ticket purchases and refunds. A booking can exist without a payment because the assessment also supports direct reservations.

```mermaid
erDiagram
    accTitle: Core Encore database relationships
    accDescr: Users request quotes and place bookings for events. A booking can have a payment, a cancellation or an admission. Organization membership scopes workspace access.
    USERS ||--o| MEMBERSHIPS : holds
    ORGANIZATIONS ||--o{ MEMBERSHIPS : includes
    ORGANIZATIONS o|--o{ EVENTS : manages
    USERS ||--o{ BOOKINGS : places
    EVENTS ||--o{ BOOKINGS : receives
    USERS ||--o{ QUOTES : requests
    EVENTS ||--o{ QUOTES : prices
    QUOTES ||--o| PAYMENTS : funds
    BOOKINGS ||--o| PAYMENTS : settles
    BOOKINGS ||--o| CANCELLATIONS : records
    BOOKINGS ||--o| ADMISSIONS : admits
```

- **Identity and access.** Passwords use salted scrypt. Session tokens are random and only their digests are stored. The API accepts a bearer token or an HTTP-only, same-site cookie. Sessions expire after seven days. Sign-out revokes the current session, and password recovery revokes all sessions. Demo email verification and reset links expire after 15 minutes and are single-use. The local mailbox is visible to anyone with access to that demo. [Authentication](../server/auth.ts) · [Account lifecycle](../server/accounts.ts)
- **Organization scope.** A membership grants an owner or staff role in one organization. Assignments restrict staff to particular events. The server derives scope from the authenticated identity and audits changes to events, team assignments, admissions, promotions and venue guides. Public venue and organization information is separate from personal profile fields. [Workspace checks](../server/scope.ts) · [Scope tests](../tests/workspace.test.ts)
- **Money and time.** Monetary values are stored in integer paise. Historical column names ending in `Cents` also hold paise. Ticket and payment API responses use rupees. The reporting API returns integer paise. UTC instants determine booking eligibility, and Bengaluru calendar dates determine reporting periods. [Schema](../server/store.ts) · [API contracts](api.md)
- **Upgrade path.** Opening the database applies transactional migrations tracked by `PRAGMA user_version`. Version 1 adds organization membership, venue details, payment attempts, refund dates, waitlists, event drafts and audit records. Version 2 converts saved budgets to integer paise. [Migration history](../server/migrations.ts)

### Reproducible demo data

A fresh seed produces 36 upcoming shows, 60 past performances, 12 venues, 2,310 bookings, 2,298 simulated payments and 198 cancellations. It includes 1,410 party admissions. Concert purchases cluster near showtime, comedy sells out early, and a print workshop’s bookings reflect its event-specific coupon. These patterns give the reports something to explain.

Use `npm run seed` against a new `DATABASE_PATH` to reproduce a season. Set `ENCORE_REFERENCE_DATE` first when comparing two test runs. Repeated seeding preserves purchases, edits and archived shows. A fixed reference far in the past produces past events because live eligibility still uses the current clock. [Season generator](../server/season.ts) · [Rerun and reconciliation tests](../tests/extension.test.ts)

### Test payments and connected features

| Action | Observable result |
| --- | --- |
| Approve a test card, UPI or net-banking order | One payment reference and one stock debit. A fully discounted order has zero due. |
| Choose the decline, timeout or cancellation instrument | The attempt is recorded. Seats and coupon capacity remain available. The buyer can retry while the quote is valid. |
| Lose the success response, then reload | The tab recovers the original receipt using the signed-in buyer and original retry key, including after the final seat was sold. |
| Cancel before the show begins | The buyer receives the recorded net amount as a simulated refund. Seats return once. |
| Join a sold-out show’s waitlist | Released seats produce a persistent notification with live availability. The first successful booking claims the seats. |
| Download a confirmed booking’s calendar entry | The file contains a stable event identifier, a UTC start time and the venue. |
| Duplicate a show in Studio | A draft copies reusable details. Publishing requires a different future date and positive capacity. The original event retains its bookings, payments and admissions. |

Quotes expire after 15 minutes or at showtime, whichever comes first. A unique settled quote and buyer-scoped retry key protect the receipt. A direct reservation records ticket value without creating a collected payment. [Checkout API examples](api.md#simulated-payment-sequence) · [Waitlist and calendar browser test](../e2e/waitlist.spec.ts)

## Backup, restore and restart

```sh
npm run db -- backup data/encore.sqlite backups/encore.sqlite
npm run db -- restore backups/encore.sqlite data/encore-restored.sqlite
```

Choose unused destination paths. Each command takes a consistent SQLite snapshot, runs integrity and foreign-key checks, then publishes the validated file. To switch to the restored database, stop the server, set `DATABASE_PATH` to the restored file and restart. A populated upgrade and restore retained the original receipt, inventory and budget and passed integrity checks with 2,299 bookings. [Backup utility](../scripts/database.mjs) · [Upgrade and restore regression](../tests/upgrade.test.ts)

## Reporting definitions

Studio compares a selected interval with the immediately preceding interval of the same length. The start and end dates are inclusive in **Asia/Kolkata**. The SQL query uses midnight on the first date up to, but excluding, midnight after the final date. Both periods are read from one database snapshot.

| Metric | Calculation and reporting date |
| --- | --- |
| Gross value, discounts and tickets sold | Count on booking date, including orders subsequently cancelled. Gross is ticket quantity times purchase-time unit price. |
| Collections, refunds and net | Collections count the captured amount on the booking date. Refunds count the refunded amount on the cancellation date. Net is collections less refunds posted within the period. |
| Average paid order | Captured paise divided by the count of positive paid orders, rounded to the nearest paise. |
| Coupon redemptions | Count successful coupon use on the booking date, including orders subsequently refunded. |
| Booking lead time | Average elapsed days between booking and scheduled start for orders placed in the period. |
| Sell-through | Confirmed tickets divided by confirmed tickets plus remaining seats for performances starting in the period. |
| Check-in rate | Admitted tickets divided by confirmed tickets for those same performances. |

The selected metric, event and period determine which rows appear in the drill-down and CSV. Empty periods and zero comparison baselines are handled explicitly. Older refunded records can lack a posting date. Their references appear separately for reconciliation. [Reporting queries](../server/reports.ts) · [Hand-checked ledger](../tests/workspace.test.ts)

## Assistant runtimes and evaluation

Ask Encore uses four read-only lookups covering the catalog, venues, the caller’s receipts and authorized organizer sales. Express enforces access and computes availability, prices, totals and dates. A model can interpret a question such as *“I’d love to catch a gig in Whitefield. What’s the cheapest ticket if I’ve only got 800 rupees?”* The returned event link and price come from the database. The application calls its local runtimes directly over HTTP or through a browser worker. [Assistant routes](../server/assistant.ts) · [Ollama integration](../server/ollama.ts)

| Mode | Setup and behavior |
| --- | --- |
| **Qwen2.5 3B Instruct** | Start Ollama at `127.0.0.1:11434` with `qwen2.5:3b` installed. The Q4_K_M weights are about 1.93 GB. The server validates the model’s proposed filters. [Model card and terms](https://huggingface.co/Qwen/Qwen2.5-3B-Instruct) |
| **SmolLM2-360M-Instruct** | Run `npm run model:setup` for the optional browser fallback. The script verifies the 270,590,880-byte Q4_K_M GGUF by SHA-256. wllama runs it in a worker on one CPU thread with a 768-token context and batch size 64. [Download and checksum](../scripts/model-setup.mjs) · [Model card](https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct) · [Quantized weights](https://huggingface.co/bartowski/SmolLM2-360M-Instruct-GGUF) |
| **Search and lookup** | Choose **Use instant search and lookup**, or use the fallback when inference is unavailable. The same identity and evidence checks apply. |

### Recorded measurements

Recorded on Windows x64 with an Intel Core i5-13420H, 16 GiB RAM and Chrome. Each figure describes its recorded run. Startup costs and warm latency depend on the runtime and machine.

| Measurement | Ollama Qwen 3B, CPU only | Browser SmolLM2 |
| --- | --- | --- |
| First model-backed answer | 24.78 s | 27.97 s |
| Subsequent timing | 2.31–3.56 s for warm model-backed answers | 7.67–30.62 s across the model-backed fixture |
| Memory observation | Ollama reported 2.00 GB loaded and zero VRAM | Chrome working set grew by 653 MiB across sampled processes after the first answer |
| Concurrent catalog request plus checkout quote | 7 ms combined | 9 ms combined |
| Evaluated outcomes | 13/13 passed, including nearby music, conversational budget and family discovery | 10/10 passed after correcting an ambiguous request. Eight exercised inference and two exercised permission boundaries. |

After installing Playwright Chromium or selecting `PLAYWRIGHT_CHANNEL=chrome`, run the following commands. The first evaluation exercises deterministic lookups. The second exercises an available real model. Qwen is preferred when discovered. The fixture also covers missing evidence, another user’s receipts and misleading instructions embedded in an event description. [Evaluation runner](../scripts/evaluate.ts)

```sh
npm run build
npm run evaluate
npm run evaluate -- --model
```

## Venue maps

Leaflet synchronizes event filters, pins and a keyboard-accessible venue selector. The demo stores coordinates, entrance information, transit and addresses locally. **Near me** asks for location on demand. Nearby music results can be sorted by straight-line distance or filtered by neighborhood.

The map uses visible OpenStreetMap tiles over HTTPS and attributes © OpenStreetMap contributors. Addresses and listings stay usable when tiles fail. Bulk download and offline prefetch are outside the public tile service’s usage policy. Directions open an external map. [Map implementation](../web/src/Map.tsx) · [Tile usage](https://operations.osmfoundation.org/policies/tiles/) · [Attribution](https://www.openstreetmap.org/copyright)

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Frontend fails to start or cannot reach the API | Vite requires port 5173. Check for an existing dev process and visit `http://127.0.0.1:3001/api/health`. Set `PORT` in the shell before starting the launcher if Express needs a different port. |
| Compiled API starts but the storefront does not load | Run `npm run build` from the repository root, then restart `npm start` there so Express can find `dist/index.html`. |
| Demo buttons are missing | Use `npm run dev`, or enable `ENCORE_DEMO=1` on a loopback host for a local compiled run. Check the terminal’s `NODE_ENV` setting. |
| Ask Encore shows **Search and lookup** | Inspect `/api/config` for `ollama` and `model`. Verify the local tag with `ollama list`, or install the optional browser weights and reopen the assistant. |
| Map tiles or browser location are unavailable | Use the venue list or neighborhood selector. The local guide still provides the address and transit information. |
| Playwright cannot launch a browser | Run `npx playwright install chromium` or set `PLAYWRIGHT_CHANNEL=chrome` when using an installed Google Chrome. |

## Submission bundle

From the repository root, create the bundle after committing the intended files, then verify it. A reviewer can clone the resulting file from any directory.

```sh
git bundle create Arpit-Shukla.bundle --all
git bundle verify Arpit-Shukla.bundle
git clone Arpit-Shukla.bundle encore
cd encore
npm ci
npm run dev
```

The bundle contains the tracked source, history, screenshots, test report and conversation archive. The demo database is generated on first launch. Optional model weights are installed separately. [Assessment evidence](../README.md#assessment-requirements-and-evidence)
