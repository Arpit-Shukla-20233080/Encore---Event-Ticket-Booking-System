# Verification report

**19 API and persistence tests passed. 6 browser tests passed.**

Recorded 2026-12-12T09:20:31.713Z at source revision `93f3eb8`. The production build and TypeScript check completed before these suites.

| Environment | Value |
| --- | --- |
| Runtime | Node 24.12.0 on win32 x64 |
| Database | File-backed SQLite 3.50.4 |
| Browser | Playwright 1.66.0 with chrome |

## Server coverage

Coverage measures the server modules loaded by the Node test suite. Browser coverage is reported as completed journeys. The server entry point is exercised by the browser suite.

| Module | Lines | Branches | Functions |
| --- | ---: | ---: | ---: |
| app.ts | 94.12% | 86.36% | 100.00% |
| auth.ts | 100.00% | 100.00% | 100.00% |
| bookings.ts | 100.00% | 100.00% | 100.00% |
| bootstrap.ts | 93.22% | 84.62% | 75.00% |
| catalog.ts | 100.00% | 100.00% | 100.00% |
| errors.ts | 100.00% | 100.00% | 100.00% |
| events.ts | 100.00% | 95.83% | 100.00% |
| frontend.ts | 100.00% | 100.00% | 100.00% |
| store.ts | 100.00% | 100.00% | 100.00% |
| all files | 98.67% | 95.71% | 98.36% |

## API and persistence

| Result | Test |
| --- | --- |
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
| Pass | a built SPA serves deep links under a hidden checkout directory and missing assets return 404 |

## Browser journeys

| Result | Test |
| --- | --- |
| Pass | sign-in, keyboard checkout and organizer inventory pass automated WCAG A/AA checks |
| Pass | registration, logout and password login survive a reload |
| Pass | discover, filter, book two tickets and return them through My bookings |
| Pass | organizer creates, edits, replenishes and deletes an event |
| Pass | mobile layout fits the screen and an empty search can be cleared |
| Pass | a lost checkout response can be recovered after all available seats were sold |

The accessibility case runs axe WCAG 2.0 and 2.1 A/AA rules on four rendered screens. It also opens checkout by keyboard and checks that Escape returns focus to its trigger. Automated checks cover a subset of accessibility requirements.

Run `npm run report` to replace this report with measurements from your environment.
