# Encore REST API

Use JSON request bodies. The base path is `/api`. Authenticated endpoints accept either `Authorization: Bearer <token>` or the session cookie issued by registration and login. Public routes include auth registration, login, `GET /health` and `GET /config`. All event and booking routes require a valid session.

| Method and path | Access | Input and successful result |
| --- | --- | --- |
| POST /auth/register | Public | `{name,email,password}`. Creates an attendee and returns 201 with `{user,token}`. Password length is 10–128. |
| POST /auth/login | Public | `{email,password}` → 200 with `{user,token}`. An invalid credential pair returns 401. |
| GET /auth/me | Signed in | 200 with `{user}`. |
| POST /auth/logout | Signed in | Revokes the session and clears the cookie. Returns 204. |
| GET /events | Signed in | Array of upcoming events ordered by start time, then code. Sold-out upcoming events remain visible. |
| GET /events/search | Signed in | Same array shape. Combine the filters below. |
| POST /events | Admin | Event fields below. Returns 201 with the created event, ID and version. |
| PUT /events/:id | Admin | Supply at least one editable event field. Optional `version` enables stale-edit detection. Returns updated event. |
| DELETE /events/:id | Admin | Archives an eligible event. Returns 204. |
| POST /events/:id/add-seats | Admin | `{"seats":50}` atomically increments available inventory. Returns updated event. |
| POST /events/:id/book | Signed in | `{"tickets":2}`. Optional `expectedUnitPrice` in rupees and `Idempotency-Key` header. Returns 201 with a receipt, or 200 on replay. |
| GET /bookings/me | Signed in | Own bookings, latest purchase first, including cancellations. |
| POST /bookings/:id/cancel | Owner | Empty body. Returns the updated receipt and restores seats once. |
| GET /bookings/checkout/:key | Owner | Read-only receipt lookup after a lost response. Unknown keys return 404. |
| GET /admin/events | Admin | All unarchived inventory including past events. |
| GET /events/:id/offers | Signed in | Active global and event-specific offers with remaining uses, discount percentage and minimum spend. |
| POST /events/:id/quote | Signed in | `{tickets,coupon?}` → 201 with quote ID, gross subtotal, discount, net due and expiry. |
| GET /discovery | Signed in | Personal preferences, saved event IDs, recommended shows with reasons, and seven-day trending shows with ticket counts. |
| PUT /me/preferences | Signed in | `{"categories":["Music"],"maxPrice":1000}`. Use an empty array for all categories and null for an unrestricted budget. |
| PUT or DELETE /me/saved/:id | Signed in | Saves or removes an event for the current account. Returns 204. |
| GET /venues | Signed in | Venue names, addresses, arrival instructions, accessibility notes and upcoming event counts. |
| PUT /admin/venues | Admin | `{name,address,arrival,accessibility}`. Optional `createOnly:true` protects an existing published guide from accidental replacement. |
| GET /admin/overview | Admin | Total confirmed bookings by value and ticket quantity, admitted ticket count, upcoming shows and event performance. Set `period=current` or `previous` to select the seven-day activity series. Days use IST. |
| GET /admin/guests | Admin | Optional `eventId` and literal `q` filters. Matches names, email addresses and booking references. The browser exports the filtered list to CSV. |
| POST /admin/guests/:id/check-in | Admin | Admits the booking's whole party. Already admitted or cancelled bookings return 409. |
| GET or POST /admin/promotions | Admin | Lists offers or creates one with `{code,percent,minSpend,limit,eventId?}`. An omitted or null event ID makes it global. |
| PATCH /admin/promotions/:code | Admin | `{"active":false}` pauses an offer. Setting true resumes it, subject to the redemption limit. |

## Simulated payment sequence

1. Request `POST /events/:id/quote` with the ticket quantity and optional coupon. Review the returned `due`, `coupon` and `expiresAt`.
2. Submit `POST /events/:id/book` with `{"tickets":2,"quoteId":"<returned ID>","instrument":"test_upi"}` and a buyer-generated `Idempotency-Key`. Supported instruments are `test_card`, `test_upi`, `test_bank`, `test_wallet`, `test_decline`, `test_timeout` and `test_cancel`. Positive simulated charges return 402 for a decline, 408 for a timeout and 409 for cancelled authorization. These outcomes leave stock and coupon usage available. A fully discounted order receives a zero-value receipt with the instrument `free`.
3. A successful response includes `payment.reference`, `payment.amount`, `payment.discount`, `payment.coupon`, `payment.instrument` and `payment.status`. The booking's `totalPrice` remains unit price multiplied by ticket quantity. Direct reservations have `payment:null`.
4. Retry an uncertain response with the same booking parameters and key, or read `GET /bookings/checkout/:key`. One quote can fund only one booking. Cancellation marks its payment refunded and releases the tickets. No third-party service is contacted.

## Create an event

```json
{
  "code": "LIVE-07",
  "name": "The Midnight Quartet",
  "venue": "Studio 8",
  "category": "Music",
  "startsAt": "2030-09-14T19:30:00+05:30",
  "ticketPrice": 499.95,
  "seatsAvailable": 80
}
```

Codes are trimmed and uppercased. They support letters, digits, hyphens and underscores. The normalized code is unique across the catalog. Date-time input must include a UTC offset or Z. Inventory can start at zero. Ticket purchases and additions use positive integers. Price, available inventory on creation and ticket count each have an upper input bound of one million.

## Search

| Parameter | Interpretation |
| --- | --- |
| `q` | Substring in the event name or venue |
| `name`, `venue` | Literal substring in the specified field |
| `category` | Case-insensitive category equality |
| `dateFrom`, `dateTo` | Inclusive bounds. Accept ISO instants or YYYY-MM-DD. Date-only boundaries cover full UTC days. The UI sends IST day boundaries as offset timestamps. |
| `neighborhood`, `stepFree` | Exact neighborhood (case insensitive) and `stepFree=1` for venues with a wheelchair-accessible entrance. |
| `minPrice`, `maxPrice` | Inclusive rupee bounds, up to two decimal places |

For example, `GET /api/events/search?name=jazz&venue=windmills&category=music&minPrice=0&maxPrice=750` combines all four conditions. The start instant must also be strictly later than the server clock.

## Booking response

A successful booking includes `id`, `userId`, the current `event` object, `tickets`, purchase-time `unitPrice`, `totalPrice`, `bookedAt` and `status`. The following excerpt shows the monetary and lifecycle fields for two tickets at ₹499.95.

```json
{
  "tickets": 2,
  "unitPrice": 499.95,
  "totalPrice": 999.9,
  "bookedAt": "2030-08-01T12:00:00.000Z",
  "status": "confirmed"
}
```

Reuse an idempotency key for retries of the same event and quantity. Reusing that buyer's key for a different event or quantity returns 409. When a checkout's outcome is unknown, look up the key before offering another purchase.

## Errors

Errors use `{"error":{"code":"…","message":"…"}}`. Validation errors also include field-level details. Responses include `X-Request-Id` for correlating a failed request with a server log entry.

| Status | Common conditions |
| --- | --- |
| 400 | Invalid count, event date, price, range, body or receipt key |
| 401 | Missing, expired or revoked session, or invalid login |
| 402 | Declined simulated payment |
| 403 | Admin-only action, non-owner cancellation or cross-site mutation |
| 404 | Missing event, booking, receipt or authenticated API route |
| 409 | Duplicate code or email, sold out, started event, repeated cancellation, stale edit, changed quote, conflicting retry key or active reservations during deletion |
| 413 | JSON body larger than 16 KB |
| 429 | Too many authentication attempts from the same IP |

## Account, venue and ticket extensions

| Route | Request and result |
| --- | --- |
| GET, PUT /me/profile | Own display name, account email and verification status, optional phone, language, neighborhood, updates, category interests and budget. PUT accepts editable fields and returns 204. |
| POST /me/password | `{current,password}` changes the signed-in account’s password. |
| POST /me/verify | In local demo mode, queue a single-use verification link. |
| POST /account/recover | Submit `{email}`. Returns the same 204 for known and unknown accounts. Local demo only. |
| GET /account/mailbox | Local demo messages with purpose, recipient, expiry and single-use token. |
| POST /account/consume | Submit `{token}` for verification or `{token,password}` for a reset. Consumed or expired links return 410. |
| GET /events/:id/guide | Event, public organization and venue guidance, plus own waitlist status. |
| POST /events/:id/waitlist | Join an upcoming sold-out show. Repeated joins create one membership. |
| GET /me/notifications | Persistent availability alerts with current seats, scheduled start and archive status. |
| GET /bookings/:id/calendar | The buyer’s confirmed booking as a downloadable iCalendar file. Foreign or cancelled reservations return 404. |
| POST /assistant | `{question,tool?,inference?,location?,neighborhood?}` returns a summary and linked evidence. Send `inference: "ollama"` for server-side interpretation with local Qwen. The response includes `model` on successful inference and `mode` on every answer. A nearby catalog question also returns matching neighborhoods. Supply a `location` with numeric `latitude` and `longitude` to order results by straight-line distance, or a neighborhood name to filter them. The optional intent is one of catalog, venue, wallet, report or clarify. The caller’s session always determines the scope. |
| GET /model/weights | Signed-in, same-origin access to explicitly installed local weights. Returns 404 until setup. |

## Organization workspaces

Use the `/workspace` prefix below. Attendees receive 403. Staff can list assigned events and guests and check them in. Owners manage their organization. Requests for an inaccessible event, venue, draft, or promotion return 404. Platform admins retain the original `/admin` routes and global access.

| Method and relative route | Behavior |
| --- | --- |
| GET /events | Unarchived inventory scoped to the organization or staff assignment. |
| POST /events, PUT or DELETE /events/:id, POST /events/:id/add-seats | Owner CRUD with the assessment validation, version checks, and cancellation rules. |
| GET /guests, POST /guests/:id/check-in | Optional `eventId` and `q` for search. Admit a confirmed party once. |
| GET, PUT /venues | Venue guide, neighborhood, lat/lng, transit, entrance and step-free status. |
| GET, POST /promotions, PATCH /promotions/:code | Create a scoped offer or set its active status. Owners supply an event ID. |
| GET, PUT /organization | Read organization, team and assignments. Save public `name`, `description` and `contact`. |
| POST /team, DELETE /team/:id | Assign a registered staff member with `{email,events:[eventId]}`, replace their assignments, or remove staff access. |
| POST /events/:id/duplicate, GET /drafts | Create and list independent event drafts. |
| POST /drafts/:id/publish | `{startsAt,capacity}` validates and publishes a new performance. |
| GET /audit | Scoped recent organizer actions, targets and UTC timestamps. |
| GET /report | Optional inclusive Bengaluru dates `from`, `to` and `eventId`. Returns current and previous metrics, both ledgers, event cohorts and legacy refunds missing a posting date. Monetary values in this response are integer paise. |

To inspect isolation directly, sign in with `POST /api/auth/login` as each demo owner. Send each returned token as a Bearer credential to `GET /api/workspace/events`. Pass an event ID from the other owner to `GET /api/workspace/report?eventId=…` to see the scoped 404. An attendee or staff token sent to the report route receives 403.
