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
2. Submit `POST /events/:id/book` with `{"tickets":2,"quoteId":"<returned ID>","instrument":"test_upi"}` and a buyer-generated `Idempotency-Key`. Allowed test instruments are `test_card`, `test_upi`, `test_wallet` and `test_decline`. The last instrument returns 402 on a positive charge. A fully discounted order receives a zero-value receipt with the instrument `free`.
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
