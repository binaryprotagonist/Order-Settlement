# OrderSettlement

Create orders with line items, record full or partial payments against them, and track what is still owed — with an over-payment guard that holds under concurrent writes.

**Live URL:** [View Live Website](https://order-settlement-one.vercel.app/)
**Demo login:** `demo@example.com` / `demo12345` (created by `npm run seed`)

---

## Contents

- [Stack and why](#stack-and-why)
- [Setup](#setup)
- [API overview](#api-overview)
- [Status derivation rules](#status-derivation-rules)
- [Edge cases and decisions](#edge-cases-and-decisions)
- [Concurrency](#concurrency)
- [Testing](#testing)
- [Deployment](#deployment)
- [Assumptions and tradeoffs](#assumptions-and-tradeoffs)
- [What I would improve before production](#what-i-would-improve-before-production)

---

## Stack and why

| Layer | Choice | Reason |
| --- | --- | --- |
| Framework | Next.js 16 (App Router) | One deployable unit serving both the REST API (Route Handlers) and the UI. A separate Express + SPA split would mean two deploys, CORS, and duplicated types for no benefit at this size. |
| Language | TypeScript (strict) | The money and status rules are the graded core; types keep cents and dollars from being mixed up silently. |
| Database | MongoDB + Mongoose 9 | The over-payment guard is a single-document conditional update, which Mongo does atomically without an explicit transaction. |
| Auth | JWT in an httpOnly cookie (`jose`) + bcryptjs | No third-party auth service to provision; the cookie is unreadable from JS, so there is no token to leak via XSS. |
| Validation | Zod | One schema produces both the parsed type and the field-level error payload the forms bind to. |
| Tests | Vitest | Fast, and runs the TypeScript source directly with the same `@/*` alias as the app. |
| Styling | Tailwind CSS v4 + Global cursor pointers | Utility classes over CSS variables, so light and dark themes come from one token set. Added custom global rules for interactive hover cursors and explicit `cursor-pointer` classes on all clickable elements. |

---

## Setup

**Prerequisites:** Node.js 20+ (developed on 22.13) and a MongoDB database — either a local `mongod` or a free MongoDB Atlas cluster.

```bash
git clone <repo-url>
cd order-settlement
npm install
```

Create your environment file:

```bash
cp .env.example .env.local
```

Fill in both values:

| Variable | Notes |
| --- | --- |
| `MONGODB_URI` | Include the database name in the path, e.g. `mongodb+srv://user:pass@cluster.mongodb.net/order-settlement`. Without it everything lands in a database called `test`. |
| `AUTH_SECRET` | Any random string of 32+ characters. Generate one with the command below. |

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Seed a demo account with one order in every status (optional but recommended — it includes the "overdue but now paid" edge case):

```bash
npm run seed
```

Run it:

```bash
npm run dev
```

Open <http://localhost:3000>. Sign up, or sign in as `demo@example.com` / `demo12345` if you seeded.

**No migrations to run.** Mongoose creates collections and indexes on first use; there is no schema-migration step for a fresh database.

### Every script

| Command | Does |
| --- | --- |
| `npm run dev` | Development server on :3000 |
| `npm run build` / `npm start` | Production build and serve |
| `npm test` | Vitest suite (integration tests skip without `MONGODB_URI`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run seed` | Reset and reseed the demo account |

---

## API overview

All endpoints are JSON. Every route except sign-up and log-in requires the session cookie, and **every query is scoped to the signed-in user's `userId`** — one user can never read or write another's orders (a mismatched owner returns `404`, not `403`, so the API does not confirm that someone else's order id exists).

Money crosses the wire in **dollars**. It is stored and computed in **integer cents**; see [Assumptions](#assumptions-and-tradeoffs).

### Auth

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/signup` | `{ email, password }` → creates the account and signs in |
| `POST` | `/api/auth/login` | `{ email, password }` → sets the session cookie |
| `POST` | `/api/auth/logout` | Clears the session cookie |
| `GET` | `/api/auth/me` | Current user, or `401` |

### Orders

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/orders?status=&page=&limit=` | List orders. `status` is one of `pending`, `partially_paid`, `paid`, `overdue`. Paginated (`limit` max 100, default 20). |
| `POST` | `/api/orders` | Create. Totals are computed server-side; any client-sent total is ignored. |
| `GET` | `/api/orders/:id` | Order detail **plus its full payment history**. |
| `PATCH` | `/api/orders/:id` | Update customer / due date; line items only while unpaid (see [Editability](#editability)). Reachable in the UI at `/orders/:id/edit`. |
| `DELETE` | `/api/orders/:id` | Allowed only while the order has no payments. Surfaced on the Edit screen behind a two-step confirm. |

### Payments

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/orders/:id/payments` | Payment history, oldest first. |
| `POST` | `/api/orders/:id/payments` | Record a payment. Server-side validation; rejects over-payment atomically. |

### Worked example

```bash
BASE=http://localhost:3000

# 1. Sign up (stores the session cookie in cookies.txt)
curl -s -c cookies.txt -X POST $BASE/api/auth/signup \
  -H 'Content-Type: application/json' \
  -d '{"email":"you@example.com","password":"password123"}'

# 2. Create the assignment's sample order: 2 x $500 = $1,000, due in 7 days
curl -s -b cookies.txt -X POST $BASE/api/orders \
  -H 'Content-Type: application/json' \
  -d '{"customer":"Acme Corp","dueDate":"2026-08-17",
       "lineItems":[{"description":"Consulting","quantity":2,"unitPrice":500}]}'
# -> { "order": { "id": "...", "total": 1000, "amountDue": 1000, "status": "pending", ... } }

# 3. Pay $400 -> partially_paid, $600 due
curl -s -b cookies.txt -X POST $BASE/api/orders/<id>/payments \
  -H 'Content-Type: application/json' \
  -d '{"amount":400,"date":"2026-08-10"}'

# 4. Pay $600 -> paid, $0 due
curl -s -b cookies.txt -X POST $BASE/api/orders/<id>/payments \
  -H 'Content-Type: application/json' \
  -d '{"amount":600,"date":"2026-08-10"}'

# 5. Try $1 more -> 422, rejected
curl -s -b cookies.txt -X POST $BASE/api/orders/<id>/payments \
  -H 'Content-Type: application/json' \
  -d '{"amount":1,"date":"2026-08-10"}'
```

### Error format

Every failure has the same shape, so a client can handle errors generically:

```jsonc
{
  "error": {
    "code": "over_payment",
    "message": "Payment of $1.00 exceeds the $0.00 still outstanding on this order.",
    "hint": "If this payment was made in error, record a refund instead.",
    "details": { "amount": ["Order is fully paid; the maximum additional payment is $0.00."] }
  }
}
```

- `message` — safe to display verbatim.
- `hint` — how to resolve it. The over-payment error always names **the maximum amount that would be accepted**, so the user can act without guessing.
- `details` — field-keyed messages, bound directly to form inputs.

| Code | HTTP | Meaning |
| --- | --- | --- |
| `validation_error` | 400 | Malformed body or failed field validation |
| `unauthorized` | 401 | Not signed in, or bad credentials |
| `not_found` | 404 | No such order *for this user* |
| `conflict` | 409 | Duplicate, e.g. email already registered |
| `order_locked` | 409 | Edit/delete blocked because payments exist |
| `over_payment` | 422 | Payment would exceed the order total |
| `internal_error` | 500 | Unexpected — details are logged, not returned |

---

## Status derivation rules

**Status is never stored.** It is recomputed from `(total, paid, dueDate, now)` on every read, so it can never drift out of sync with the payments that actually exist. The logic lives in one place — [`src/lib/status.ts`](src/lib/status.ts) — and the rules overlap, so precedence matters:

| Order | Status | Condition |
| --- | --- | --- |
| 1 | `paid` | `paid >= total`. Checked first, so it beats a past due date. |
| 2 | `overdue` | Past the due date and a balance remains — whether or not partial payments exist. |
| 3 | `partially_paid` | `0 < paid < total`, not yet past due. |
| 4 | `pending` | Nothing paid, not yet past due. |

**"Past due" means after the end of the due date's day.** An order due today is not overdue until tomorrow. Due dates are day-granular and normalised to UTC midnight on write, so an order created at 23:00 does not age differently from one created at 09:00.

Filtering by status has to work in the database (otherwise pagination counts would be wrong), so `statusFilter` in [`src/lib/orders.ts`](src/lib/orders.ts) expresses the same four rules as Mongo queries. Two implementations of one rule set is a real risk, so **a test asserts the query results and `deriveStatus` agree** for every status, over a fixture containing all four cases.

---

## Edge cases and decisions

### An order that was overdue but is now fully paid

**It reports `paid`, not `overdue`.** The `paid` check runs first. An invoice settled two weeks late is settled — it needs no chasing, and leaving it in the overdue bucket would inflate the outstanding figure on the dashboard with money already received. Covered by a named test in [`tests/status.test.ts`](tests/status.test.ts) and by a seeded order (Stark Logistics) so it is visible in the UI.

### An order that is both late and partially paid

**It reports `overdue`.** Both rules match; lateness is the more actionable fact. The dashboard still shows exactly how much has been paid, so nothing is hidden by the choice.

### Payment on the due date itself

Not overdue. The boundary is the end of the due day.

### <a id="editability"></a>Are orders editable after the first payment?

**Partly — and deliberately so:**

| Field | Before any payment | After a payment exists |
| --- | --- | --- |
| Customer | Editable | Editable |
| Due date | Editable | Editable |
| Line items | Editable | **Locked** (`409 order_locked`) |
| Delete order | Allowed | **Blocked** (`409 order_locked`) |

Customer and due date are corrections and renegotiations — they do not touch the money, so blocking them would only make users work around the system. Line items are frozen because lowering the total underneath recorded payments would retroactively turn a valid payment into an over-payment, an inconsistency the guard cannot repair after the fact. Deletion is blocked for the same reason: a settlement record should never be orphaned. To restructure a paid order, void it and raise a new one.

The rule is enforced in [`src/lib/orderService.ts`](src/lib/orderService.ts) — deliberately not in the route handler, so it can be tested directly rather than through HTTP and a session cookie. The **Edit** screen mirrors it: once a payment exists, the line-item inputs are disabled and the reason is stated inline, so a user is told why rather than discovering it via an error on submit.

### Exact-change payments

A payment for exactly the remaining balance is accepted; one cent more is rejected. Because everything is integer cents, `$999.99 + $0.01` on a `$1,000` order settles exactly — with float dollars it can leave a fraction of a cent outstanding forever.

### Over-payment when nothing is outstanding

A distinct message ("already paid in full") rather than "exceeds the $0.00 outstanding", which reads like a bug.

### Zero-total orders

Rejected at creation. `deriveStatus` still treats a zero total as settled, as a safety net against legacy or imported data.

### Consistent Interactive UI Indicators (Cursor Pointers)

To enhance visual usability and align with standard web interaction patterns:
- **Global Reset**: We have added a global rule in `src/app/globals.css` targeting all inherently clickable and interactive elements (`a`, `button`, `select`, `label`, input elements, and `[role="button"]`) to always display a cursor pointer on hover.
- **Explicit Utility Styling**: We have audited and decorated all key links, navigation tabs, table action elements (like customer name detail links), and forms (`src/components/ui.tsx`, dashboard filter tabs, logout button, order forms) with explicit `cursor-pointer` classes. This ensures clear, responsive, and consistent feedback across different browsers.

---

## Concurrency

**The problem.** Two payments submitted at the same moment against the same order. The naive implementation reads the order, checks `paid + amount <= total` in Node, then writes. Two concurrent $600 payments on a $1,000 order that already has $400 against it *both* read `paid = 400`, both conclude there is room, and both write — leaving the order $200 over-paid with no error raised anywhere.

**The approach taken.** The check and the write are one atomic document update, with the condition in the *query* via `$expr`, so MongoDB evaluates it against the document as it exists at write time, under that document's lock:

```js
Order.findOneAndUpdate(
  { _id, userId, $expr: { $lte: [{ $add: ["$paidCents", amount] }, "$totalCents"] } },
  { $inc: { paidCents: amount } },
)
```

The loser of the race matches zero documents, and is rejected with the balance actually remaining. No read-modify-write window, no application-level locking, no optimistic-retry loop.

For that guard to be a single-document operation, each order carries a denormalised `paidCents` counter. Payments remain the source of truth; the counter is only ever moved by the `$inc` inside the guard.

**Two documents change** (the counter and the new payment row), so:

- On a replica set or Atlas — including every real deployment of this app — both writes commit in **one transaction**.
- On a standalone `mongod`, where transactions are unavailable, the counter moves first and is compensated with a reversing `$inc` if the payment insert fails. The guard itself is atomic either way; only the rare cleanup path differs.

This is **implemented and tested**, not just documented: [`tests/payments.integration.test.ts`](tests/payments.integration.test.ts) fires two conflicting payments in parallel and asserts exactly one succeeds, then fires twenty concurrent $1 payments at a $10 order and asserts exactly ten succeed, the counter lands on exactly $10.00, and it equals the summed payment rows.

---

## Testing

```bash
npm test
```

**Unit tests** (no database, always run):

- `tests/money.test.ts` — cent conversion including the float traps (`19.99`, `0.1 + 0.1 + 0.1`), line-item math, exactness across 1,000 lines.
- `tests/status.test.ts` — every status, the precedence between overlapping rules, the overdue boundary, the paid-late edge case, and the full pending → partially_paid → paid transition from the assignment's scenario.
- `tests/orders.test.ts` — totals, due-date normalisation, and request validation.

**Integration tests** need a real MongoDB. They run automatically when `MONGODB_URI` is set and **skip otherwise**, so `npm test` passes on a clean checkout.

`tests/orders.integration.test.ts` covers the editability rules:

- customer, due date, and line items are all editable while an order is unpaid, with totals recomputed;
- once a payment exists, customer and due date still change but line items are refused with `order_locked`, and the stored total is left intact;
- deletion works while unpaid and is refused once paid;
- another user's order is invisible to read, update, and delete alike;
- a malformed id is a `404`, not a cast error.

`tests/payments.integration.test.ts` covers the money path:

- the assignment's sample scenario end to end, including the rejected $1;
- over-payment rejection, and that the error names the maximum allowed amount;
- exact-change settlement;
- no orphaned payment row is written when a payment is rejected;
- the two concurrency tests described above;
- ownership isolation — one user cannot pay another user's order;
- `statusFilter` (database) and `deriveStatus` (application) return identical sets.

---

## Deployment

Deployed on **Vercel** with **MongoDB Atlas**.

1. Create a free Atlas cluster (M0) and a database user. Under **Network Access**, allow `0.0.0.0/0` — Vercel's functions do not have static egress IPs on the free plan.
2. Push this repository to GitHub and import it at [vercel.com/new](https://vercel.com/new). It is a stock Next.js app; no build configuration is needed.
3. Add both environment variables (`MONGODB_URI`, `AUTH_SECRET`) in **Settings → Environment Variables** for Production, Preview, and Development, then deploy.
4. Optionally seed the deployed database by pointing `.env.local` at the Atlas URI locally and running `npm run seed`.

Atlas is a replica set, so the payment path uses real transactions in production.

---

## Assumptions and tradeoffs

**Money is integer cents everywhere.** Floats cannot represent `0.1` exactly, and the over-payment guard is an equality-sensitive comparison — a fraction of a cent of drift means an order can never be marked paid. Dollars appear only at the API and UI boundary. The tradeoff is a conversion at each boundary, which is contained in [`src/lib/money.ts`](src/lib/money.ts).

**Single currency (USD), no FX.** The brief has no currency field. Multi-currency would need a currency per order and would make cross-order totals meaningless without a rate table.

**Order total equals subtotal.** As specified — no order-level tax or discount. `totalCents` is still stored separately from `subtotalCents` so tax or discounts can be added later without every consumer changing.

**Denormalised `paidCents` on the order.** This is what makes the guard a single atomic document update, and it keeps the dashboard from aggregating payments for every row. The cost is one derived field that must only ever be written inside the guard; the concurrency test asserts it stays equal to the sum of the payment rows.

**Due dates are dates, not timestamps.** Normalised to UTC midnight. Real invoicing is day-granular, and it makes "overdue" independent of the user's timezone — at the cost of a user near the date line potentially seeing a day's difference.

**Sessions are stateless JWTs in an httpOnly cookie.** No session store to run, and it works on serverless. The tradeoff is that a session cannot be revoked server-side before its 7-day expiry; a token version on the user document would fix that.

**Ownership is enforced by query scoping**, not by a middleware layer — every query carries `userId`. It is simple and has no bypass, but it relies on that filter being present in each query rather than being structurally impossible to omit.

**Status filtering is duplicated** between the application (`deriveStatus`) and the database (`statusFilter`). Filtering in Node instead would break pagination counts. A test pins the two implementations together.

**Server components read the database directly** rather than the app calling its own HTTP API — that would be a needless network hop with cookie forwarding. The REST API is complete and independently usable; the UI just takes the shorter path to the same serialisers.

---

## What I would improve before production

1. **Rate-limit authentication.** Sign-up and log-in have no throttling; both are brute-forceable. Upstash Ratelimit or an equivalent keyed on IP and email.
2. **Email verification and password reset.** There is currently no way back into an account.
3. **Refunds and an audit log** (the assignment's stretch goals). Refunds need a signed `Payment.kind` or a separate `Refund` entity so the paid total can move down without deletion; an audit log needs an append-only `OrderEvent` collection written inside the same transaction as the payment.
4. **Revocable sessions.** A `tokenVersion` on the user, checked on each request, so sign-out-everywhere and compromise response are possible.
5. **Idempotency keys on payments.** A double-clicked submit or a client retry after a timeout currently records two payments. An `Idempotency-Key` header with a unique index would make retries safe.
6. **A background job for overdue transitions.** Status is derived on read, which is correct but silent — nothing notifies a user that an order went overdue. A daily job would drive reminder emails.
7. **Structured logging and error tracking.** `console.error` is not enough; Sentry plus a request id on every response.
8. **End-to-end tests.** The API and business logic are covered; the UI flows are not. Playwright over sign-up → create → pay → over-pay would close that gap.
9. **Cursor pagination.** `skip`/`limit` degrades on large offsets. Fine at this scale, wrong at 100k orders.
10. **A soft-delete/void path for paid orders**, since deletion is deliberately blocked and there is currently no way to retire a mistaken order that has payments.
