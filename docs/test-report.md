# Verification report

**33 API and persistence tests passed. 18 browser tests passed.**

Recorded 2026-12-12T11:58:59.181Z at source revision `bd55a0b`. The production build and TypeScript check completed before these suites.

| Environment | Value |
| --- | --- |
| Runtime | Node 24.12.0 on win32 x64 |
| Database | File-backed SQLite 3.50.4 |
| Browser | Playwright 1.66.0 with chrome |

## Server coverage

Coverage measures the server modules loaded by the Node test suite. Browser coverage is reported as completed journeys. The server entry point is exercised by the browser suite.

| Module | Lines | Branches | Functions |
| --- | ---: | ---: | ---: |
| accounts.ts | 100.00% | 83.87% | 100.00% |
| app.ts | 92.98% | 82.61% | 90.00% |
| assistant.ts | 94.24% | 86.67% | 80.00% |
| auth.ts | 100.00% | 100.00% | 100.00% |
| bookings.ts | 100.00% | 100.00% | 100.00% |
| bootstrap.ts | 95.06% | 92.31% | 75.00% |
| catalog.ts | 100.00% | 100.00% | 100.00% |
| commerce.ts | 95.68% | 91.89% | 83.33% |
| demo-studio.ts | 100.00% | 81.82% | 100.00% |
| discovery.ts | 100.00% | 100.00% | 100.00% |
| errors.ts | 100.00% | 100.00% | 100.00% |
| events.ts | 100.00% | 94.92% | 100.00% |
| frontend.ts | 100.00% | 100.00% | 100.00% |
| migrations.ts | 100.00% | 85.71% | 100.00% |
| ollama.ts | 98.00% | 61.54% | 100.00% |
| preferences.ts | 100.00% | 88.89% | 100.00% |
| reports.ts | 100.00% | 100.00% | 100.00% |
| scope.ts | 100.00% | 87.50% | 100.00% |
| season.ts | 100.00% | 98.46% | 100.00% |
| store.ts | 100.00% | 100.00% | 100.00% |
| studio.ts | 100.00% | 95.65% | 100.00% |
| tickets.ts | 34.38% | 83.33% | 44.44% |
| workspace.ts | 98.14% | 60.00% | 96.67% |
| all files | 96.12% | 88.66% | 92.79% |

## API and persistence

| Result | Test |
| --- | --- |
| Pass | recovery links are local, expire and revoke sessions once; profile verification survives a reset |
| Pass | model-assisted discovery interprets a conversational request and keeps the actual ticket evidence |
| Pass | nearby music includes concerts and ranks available shows before limiting the results |
| Pass | registration normalizes email, hashes passwords and never grants a requested admin role |
| Pass | login issues a revocable session and expires it at the time boundary |
| Pass | bad credentials, invalid email and short passwords return actionable errors |
| Pass | booking captures owner, event, time, quantity and exact price across later edits and a database reopen |
| Pass | invalid counts, insufficient stock, missing events and started events cannot consume seats |
| Pass | competing checkouts cannot oversell; inventory and records roll back together on an insert failure |
| Pass | retry keys are scoped to the buyer and reject reuse with different quantities or events |
| Pass | only the owner can cancel once; archive preserves cancelled booking history |
| Pass | cancellation closes at the exact start instant |
| Pass | independent API workers with their own SQLite connections compete for the same final seat |
| Pass | an old checkout quote cannot silently charge a changed price; replay keeps the original receipt |
| Pass | configuration, privacy headers, admin catalog and error responses have stable contracts |
| Pass | seeding is repeatable and genuine organizer provisioning does not elevate existing accounts |
| Pass | all catalog reads require a session and all inventory mutations require an administrator |
| Pass | unique codes survive case differences, partial updates and collision attempts |
| Pass | search combines literal case-insensitive text, category, inclusive date and price limits |
| Pass | inventory rejects malformed event fields and invalid seat additions without mutation |
| Pass | a sold-out free event remains discoverable and can be restocked |
| Pass | two approved quotes compete for one redemption and a zero-due order gets a free receipt |
| Pass | reporting can compare the two seven-day periods and venue creation detects duplicate names |
| Pass | priced quotes bind an owner and inventory; approved charges replay once and refund the discounted amount |
| Pass | quotes expire and recheck price, promotion state, redemption cap and available seats at settlement |
| Pass | saved interests, budget and bookmarks shape discovery; trends count only recent confirmed tickets |
| Pass | organizer workspace reports net sales, searchable admission, and published venue details |
| Pass | rich seed reconciles seats, preserves edits and isolates owner and staff workspaces |
| Pass | refund date, failed authorizations and waitlist notification reconcile to an owned receipt |
| Pass | a built SPA serves deep links under a hidden checkout directory and missing assets return 404 |
| Pass | upgrade preserves existing booking IDs, stock and purchase prices; backup and restore survive restart |
| Pass | owners manage their team, venues and promotions; guest lists, admissions, audits and reports enforce scope |
| Pass | search, individual receipt lookup and tool routing return scoped evidence without private fields |

## Browser journeys

| Result | Test |
| --- | --- |
| Pass | sign-in, discovery, keyboard checkout, demo payment and organizer overview pass automated WCAG A/AA checks |
| Pass | Ask Encore shows the closest available music first and links to the event |
| Pass | Ask Encore offers a neighborhood when the browser denies location |
| Pass | map and profile stay usable on mobile when tiles and model are unavailable |
| Pass | organization owner investigates a change, exports rows and publishes a duplicate; staff see assigned guests |
| Pass | registration, logout and password login survive a reload |
| Pass | discover, filter, book two tickets and return them through My bookings |
| Pass | organizer creates, edits, replenishes and deletes an event |
| Pass | mobile layout fits the screen and an empty search can be cleared |
| Pass | a lost checkout response can be recovered after all available seats were sold |
| Pass | an attendee redeems a coupon, retries a declined instrument, pays with UPI and sees the refund |
| Pass | interests, saved events and venue information survive navigation and reload |
| Pass | mobile organizer navigation and payment fit a 390px viewport |
| Pass | organizer navigates studio, admits a guest, exports the list, publishes a guide and pauses an offer |
| Pass | a cancellation notifies the waitlist; a returning attendee retries net banking, downloads the calendar and reads the receipt |
| Pass | organizer sign-in preserves a report link and other tabs follow account changes |
| Pass | the owner stays in Studio across navigation, refresh and account settings, and can explicitly open personal tickets |
| Pass | door staff and attendees see their own workspace and explicit feedback for unavailable organizer links |

The accessibility case runs axe WCAG 2.0 and 2.1 A/AA rules on sign-in, discovery, ticket selection, payment and the organizer overview. It also opens checkout by keyboard and checks that Escape returns focus to its trigger. Automated checks cover a subset of accessibility requirements.

Run `npm run report` to replace this report with measurements from your environment.
