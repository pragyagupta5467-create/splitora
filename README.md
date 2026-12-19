# Split Bills (Splitora)

Full-stack group expense management and settlement application built with React, Node.js, Express, and MongoDB. Groups track shared expenses in integer paise, split costs using four calculation modes, compute live balances, simplify debts, automate recurring bills, and view spending insights derived from persisted records.

## Core Features

- **Authentication & Persistent Sessions:** User registration, credential login, bcrypt password hashing (`10` rounds), JWT access tokens (`15m`), `HttpOnly` refresh cookies (`7d`) rotated via SHA-256 hash records in MongoDB (`/auth/refresh`), and editable display names (`PATCH /users/me/profile`).
- **Groups, Members & Invitations:** Create groups (`>= 2` unique members), edit group names/icons (`PATCH /groups/:id` for creators), add or remove settled members, and generate single-use SHA-256 hashed invite links (`72h` expiry, `Pending`/`Accepted`/`Expired`/`Revoked`) with clipboard copy and WhatsApp `wa.me` sharing.
- **Expense Tracking & Four Split Modes:** Record expenses (`₹1.00`–`₹1,00,000.00`) with title, category, payer, participants (`>= 2`), and custom `expenseDate`. Supports **Equal**, **Exact**, **Percentage**, and **Shares** splits with live previews, edit/delete (blocked if linked payments are `PAID`), and CSV export.
- **Balances, Settlements & UPI Requests:** Dynamic net balances (`Total Paid - Total Share + Settlements`), simplified Who Pays Whom transfers, manual settlement recording, UPI VPA linking (without collecting PINs or OTPs), per-debtor `PaymentRequest` tracking, and QR/UPI intent links (server-side verification activates when Razorpay keys are set; otherwise requests stay `PENDING`).
- **Recurring Expenses:** Daily, weekly, and monthly schedules (`ACTIVE`/`PAUSED`/`STOPPED`) processed on boot and every 60 seconds by a backend scheduler with atomic duplicate prevention.
- **Smart Spending Insights:** Custom SVG charts for monthly spend, category allocation, cumulative trends, group comparisons, month-over-month category deltas, and per-member contribution breakdowns.

*Screenshots:* No screenshot images are stored yet (`frontend/public/assets/splitora-logo.svg` is the vector brand asset); capture UI views into `docs/screenshots/` after starting the app locally.

## Tech Stack

- **Frontend:** React 18, Vite 7, JavaScript (ES Modules), React Router DOM v6, Axios, Tailwind CSS 3, PostCSS, `qrcode`, custom SVG charts (`Charts.jsx`)
- **Backend:** Node.js, Express 4, CommonJS REST API, `cors`, `dotenv`, `jsonwebtoken`, `bcryptjs`
- **Database:** MongoDB with Mongoose 8 ODM
- **Testing & Deployment Target:** `node --test`, Supertest, `mongodb-memory-server` · Vercel (SPA) + Render (API & scheduler) + MongoDB Atlas

## System Architecture

```mermaid
flowchart LR
    Browser["React + Vite SPA (Axios)"] -->|"JSON + Cookies / Bearer JWT"| Security["Security MW (Headers, Sanitizer, Rate Limit)"]
    Security --> DB["DB Readiness MW (ensureDbConnection)"]
    DB --> Auth["JWT Auth MW (authMiddleware.js)"]
    Auth --> Services["Controllers & Domain Services"]
    Scheduler["Recurring Scheduler (server.js 60s Tick)"] --> Services
    Services --> MongoDB[("MongoDB")]
```

1. **Auth & Interceptor Flow:** Access tokens live strictly in JavaScript memory (`api.js`), while `HttpOnly` refresh cookies maintain sessions across refreshes. On `401`, Axios runs a single-flight `POST /auth/refresh` and retries the request; unexpected `text/html` fallback responses are rejected with a clear diagnostic error.
2. **Backend Request Pipeline:** `app.js` mounts routes at both `/` and `/api`, applies security headers and `$`-operator sanitization, verifies MongoDB readiness (`ensureDbConnection`), and delegates to domain services (`splitService`, `balanceService`, `groupService`, `recurringExpenseService`, `paymentService`, `analyticsService`).

## Application Workflow

1. User registers (`/register`) or accepts an invite link (`/invite/:token`) -> backend hashes password, stores user, issues access JWT + `HttpOnly` refresh cookies.
2. User creates a group (`>= 2` members) or shares an invite link -> invited user authenticates and joins automatically.
3. Member adds an expense (`Equal`, `Exact`, `Percentage`, or `Shares`) -> backend stores `Expense`, `ExpenseShare`, and debtor `PaymentRequest` documents.
4. Balances (`Paid - Share + Settlements`) and simplified Who Pays Whom transfers recalculate dynamically from ledger records; settlements (`POST /groups/:id/settlements`) or verified Razorpay payments update balances and history.
5. Recurring bills execute automatically via `processDueRecurringExpenses` and appear alongside live charts and MoM insights on `/analytics`.

## Expense Splitting & Balance Logic

All rupee strings are parsed into integer **paise** (`₹1.00 = 100` paise) to prevent floating-point rounding errors:

```js
// Equal split remainder distribution (splitService.js): ₹100.00 (10000 paise) / 3 -> [3334, 3333, 3333]
const remainder = amountPaise % memberCount;
const baseShare = (amountPaise - remainder) / memberCount;
```

- **₹900 Example:** A pays `90000` paise shared equally among A, B, C -> each owes `30000` paise (`₹300.00`). Balances (`Paid - Share`): **A = `+₹600.00`**, **B = `-₹300.00`**, **C = `-₹300.00`**. Who Pays Whom: `B -> A (₹300.00)`, `C -> A (₹300.00)` (zero-sum invariant `= 0`).
- **Exact / Percentage / Shares:** Exact splits enforce integer sums matching `amountPaise`. Percentages (`10000` basis points) and shares compute proportional floors with `BigInt` and assign remainder paise via largest-remainder sorting (tie-broken by participant order).
- **Debt Simplification & Dynamic Derivation:** `calculateWhoPaysWhom` (`balanceService.js`) sorts creditors and debtors descending and greedily pairs largest balances (`Math.min(creditor, debtor)`). Balances are computed on read from `Expense` and `Settlement` records rather than cached on `Group` so edits/deletes cannot cause drift.
- **Recurring Deduplication (`recurringExpenseService.js`):** Each 60s tick atomically claims a due rule with `findOneAndUpdate({ _id, status: 'ACTIVE', nextRunAt: slot })` before inserting an `Expense` guarded by a unique partial index `{ recurringExpense: 1, scheduledFor: 1 }`.

## Database Schema & Relationships

```mermaid
erDiagram
    USER ||--o{ GROUP : "createdBy / members"
    USER ||--o{ REFRESH_TOKEN : "owns"
    USER ||--o{ EXPENSE : "paidBy"
    GROUP ||--o{ EXPENSE : "contains"
    GROUP ||--o{ SETTLEMENT : "records"
    GROUP ||--o{ RECURRING_EXPENSE : "schedules"
    GROUP ||--o{ GROUP_INVITATION : "invites"
    EXPENSE ||--o{ EXPENSE_SHARE : "splits into"
    EXPENSE_SHARE ||--o| PAYMENT_REQUEST : "generates"
    PAYMENT_REQUEST ||--o{ PAYMENT_TRANSACTION : "tracks"
    PAYMENT_REQUEST ||--o| SETTLEMENT : "settled via"
    RECURRING_EXPENSE ||--o{ EXPENSE : "generates"
```

| Model | Key Fields | Indexes & Constraints |
| :--- | :--- | :--- |
| `User` | `name`, `email`, `password` (`select: false`), `preferences`, `upiDetails` | Unique lowercase `email` |
| `Group` | `name`, `icon`, `createdBy`, `members` | `>= 2` unique `members`; `{ members: 1 }` |
| `Expense` | `group`, `description`, `category`, `amount` (paise), `paidBy`, `expenseDate`, `splitType`, `splits`, `recurringExpense`, `scheduledFor` | `{ group: 1, expenseDate: -1, createdAt: -1 }`; partial unique `{ recurringExpense: 1, scheduledFor: 1 }` |
| `ExpenseShare` | `group`, `expense`, `user`, `paidBy`, `amount`, `status` | Unique `{ expense: 1, user: 1 }` |
| `Settlement` | `group`, `fromUser`, `toUser`, `amount`, `note`, `paymentRequest`, `transactionRef`, `verificationMethod` | `{ group: 1, createdAt: -1 }` |
| `RecurringExpense` | `group`, `description`, `amount`, `paidBy`, `splitType`, `participantIds`, `frequency`, `nextRunAt`, `status`, `generatedCount` | `{ status: 1, nextRunAt: 1 }` |
| `GroupInvitation` | `tokenHash`, `group`, `intendedGroupName`, `invitedBy`, `invitedEmail`, `status`, `expiresAt`, `acceptedBy` | Unique SHA-256 `tokenHash` |
| `PaymentRequest` / `PaymentTransaction` | `fromUser`, `toUser`, `amount`, `transactionRef`, `upiUri`, `status`, `providerOrderId`, `verifiedByWebhook` | Unique `transactionRef` |
| `RefreshToken` | `user`, `tokenHash`, `persistent`, `revoked`, `expiresAt` | Unique SHA-256 `tokenHash` |

## API Endpoints

Routes accept `Authorization: Bearer <token>` or `HttpOnly` cookies; money values are integer paise.

| Group | Endpoints | Notes / Auth |
| :--- | :--- | :--- |
| Health | `GET /health`, `GET /api/health` | Public; returns `{ status, dbConnected }` |
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` | Public + rate-limited (`30/min`); `/me` requires JWT |
| Users | `GET /users`, `PATCH /users/me/profile`, `PATCH /users/me/preferences`, `GET/PUT/DELETE /users/me/payment-settings` | JWT required |
| Groups & Members | `POST/GET /groups`, `GET/PATCH /groups/:id`, `POST /groups/:id/members`, `DELETE /groups/:id/members/:memberId` | Member (`403` otherwise); `PATCH` group & `DELETE` member require creator |
| Expenses & Export | `POST /groups/:id/expenses`, `PUT/DELETE /groups/:id/expenses/:expenseId`, `GET /groups/:id/expenses/export` | Member; edit/delete blocked if linked payments are `PAID` |
| Settlements | `POST /groups/:id/settlements` | Member; persists transfer & settles optional linked `PaymentRequest` |
| Invitations | `POST/GET /invitations`, `GET /invitations/:token`, `POST /invitations/:token/accept`, `POST /invitations/:id/revoke` | Preview is public; group create/revoke requires creator |
| Recurring | `GET/POST /recurring-expenses`, `PUT/DELETE /recurring-expenses/:id`, `POST /recurring-expenses/:id/stop` | Member (`403` for non-members) |
| Payments | `GET /payments`, `POST /payments/requests/from-settlement`, `POST /payments/requests/:id/initiate\|cancel`, `POST /payments/verify`, `POST /payments/webhooks/razorpay` | JWT (`initiate` restricted to debtor); webhook uses raw body + HMAC |
| Insights | `GET /dashboard`, `GET /analytics`, `GET /settlements`, `GET /activity` | JWT; MoM comparison, top category/group, contribution breakdown |

## Folder Structure

```text
Splitora/
├── .gitignore                        # Ignores .env*, node_modules, dist, logs, .mongodb-data
├── backend/
│   ├── app.js, server.js             # Express routes (`/` + `/api`), CORS, startup guards, 60s scheduler
│   ├── config/                       # db.js (pool + ensureDbConnection), env.js
│   ├── controllers/, routes/         # Thin HTTP handlers and route definitions
│   ├── middleware/                   # authMiddleware.js, errorMiddleware.js, securityMiddleware.js
│   ├── models/, services/            # 9 Mongoose schemas + RefreshToken; domain & calculation services
│   ├── seed/                         # `npm run seed` CLI (`aarav@splitora.app`, `priya@splitora.app`, `rohan@splitora.app` / `Password123`)
│   └── tests/                        # node --test + Supertest + mongodb-memory-server suites
└── frontend/
    ├── vercel.json                   # SPA rewrites excluding /assets/*
    ├── public/assets/                # splitora-logo.svg
    └── src/                          # App.jsx, context/, hooks/, pages/, components/, services/, utils/
```

## Local Setup & Environment Variables

Requires **Node.js v18+** and **MongoDB** (`mongodb://127.0.0.1:27017/splitora` locally or Atlas URI).

```bash
git clone https://github.com/pragyagupta5467-create/splitora.git
cd Splitora/backend && npm install && cp .env.example .env
npm run seed   # Optional: creates 3 test users for local evaluation
npm start      # Runs Express API + 60s recurring scheduler on :5000

cd ../frontend && npm install && cp .env.example .env
npm run dev    # Runs Vite SPA on :5173 (proxies /api -> 127.0.0.1:5000)
```

| Service | Variable | Purpose | Required | Placeholder / Default |
| :--- | :--- | :--- | :--- | :--- |
| Backend | `NODE_ENV`, `PORT` | Runtime mode and listening port | Prod / Opt | `development`, `5000` |
| Backend | `MONGODB_URI` | MongoDB URI (non-localhost enforced in prod) | Yes (prod) | `mongodb://127.0.0.1:27017/splitora` |
| Backend | `JWT_SECRET`, `JWT_REFRESH_SECRET` | Access & refresh JWT signing secrets | Yes | Strong random secrets |
| Backend | `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` | Token lifetimes | Optional | `15m`, `7d` |
| Backend | `CLIENT_ORIGIN` | Allowed frontend origins for CORS & invite links | Yes (prod) | `http://localhost:5173` |
| Backend | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Optional Razorpay verification credentials | Optional | Empty |
| Frontend | `VITE_API_BASE_URL` | Backend API base URL (`https://...` in prod) | Yes (prod) | `/api` |

## Security, Error Handling & Testing

- **Security:** `bcryptjs` hashes, SHA-256 hashed refresh/invite tokens, security headers (`nosniff`, `DENY`, `no-referrer`), `100kb` payload limit, recursive `$`-operator sanitization, and in-memory IP rate limiting (`30 req/min`) on `/auth/register`, `/auth/login`, `/auth/refresh`. Known `npm audit` advisories exist in `react-router-dom` (`7.x` major fix) and `mongoose`/`mongodb` (`9.x` major fix); multi-instance scaling would need Redis-backed rate limiting.
- **Validation & Errors:** Centralized `errorMiddleware.js` normalizes `AppError`, Mongoose validation (`400`), duplicate key errors (`400`/`409`), `401` expired auth, `403` group access errors, `410` expired/revoked invites, and `503` DB unavailability.
- **Tests:** Run `cd backend && npm test` -> **34/34 tests passing across 9 suites** (`api`, `advancedFeatures`, `invitations`, `splitAndBalance`, `upiAndPayments`). Run `cd frontend && npm run build` to verify the production Vite bundle.

## Deployment (Vercel + Render + MongoDB Atlas)

External live deployment is not yet executed; configuration is prepared as follows:

- **MongoDB Atlas:** Provision cluster, configure Render IP access, and copy `mongodb+srv://...` URI.
- **Render (Backend):** Root `backend`, Build `npm ci`, Start `npm start` (keeps persistent 60s recurring scheduler running; `server.js` fails fast if `NODE_ENV=production` lacks external `MONGODB_URI`, `JWT_SECRET`, or `CLIENT_ORIGIN`).
- **Vercel (Frontend):** Root `frontend`, Build `npm run build`, Output `dist`, SPA rewrites in `frontend/vercel.json`, and `VITE_API_BASE_URL=https://<render-service>.onrender.com`. *(Cross-domain deployments without an `/api` rewrite rely on third-party `SameSite=None` cookies, which strict browser privacy modes may block.)*

## Contributing, License & Author

- **Contributing:** Fork, branch from `main`, run `npm test` and `npm run build`, never commit `.env` files, and submit a PR.
- **License:** No `LICENSE` file exists yet; add one (e.g., MIT) before public distribution.
- **Author:** **Pragya Gupta** — [github.com/pragyagupta5467-create/splitora](https://github.com/pragyagupta5467-create/splitora)
