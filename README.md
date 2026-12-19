# Splitora — Split Bills

A full-stack group expense management and settlement application built for tracking shared bills, calculating exact balances, simplifying debts, automating recurring expenses, and generating real spending insights.

## Overview

When multiple people pay for shared expenses across trips or households, manual tracking quickly leads to rounding errors and confusing settlement chains. **Splitora** solves this with a shared MongoDB-backed ledger where every expense, split share, recurring schedule, and settlement updates balances in real time.

All monetary values are stored and computed strictly as **integer paise** (`₹1.00 = 100` paise) so splits never lose or create money from floating-point rounding.

## Core Features

- **Authentication & User Profiles:** Email/password registration and login using `bcryptjs` password hashing, short-lived JWT access tokens (`15m`), `HttpOnly` refresh cookies (`7d`) rotated via SHA-256 records (`/auth/refresh`), editable display names (`PATCH /users/me/profile`), and persisted Light/Dark themes.
- **Groups & Invitations:** Create groups with at least two unique registered members, edit group name and icon (`PATCH /groups/:id` for creators), add or remove settled members, and share single-use SHA-256 hashed invite links (`72h` expiry, `Pending` / `Accepted` / `Expired` / `Revoked`) via clipboard copy or WhatsApp.
- **Expenses & Four Split Modes:** Add, edit, and delete expenses (`₹1.00`–`₹1,00,000.00`) with category, custom `expenseDate`, payer, participants (`>= 2`), CSV export, and live previews across **Equal**, **Exact Amounts**, **Percentage**, and **Shares** split modes.
- **Balances, Settlements & UPI Requests:** Dynamic net balances (`Paid - Share + Settlements`), simplified **Who Pays Whom** transfers, manual settlement recording, UPI VPA linking (no PIN/OTP collected), per-debtor `PaymentRequest` tracking, and QR/UPI intent links (automatic payment verification runs when Razorpay credentials are configured; otherwise requests remain `PENDING`).
- **Recurring Expenses:** Schedule `daily`, `weekly`, or `monthly` bills processed on startup and every 60 seconds by a backend scheduler with atomic duplicate prevention, pause/resume, edit, stop, and delete controls.
- **Smart Spending Insights:** Custom SVG charts for monthly spending, category breakdown, cumulative spend trends, group comparisons, month-over-month category deltas, and per-member contribution breakdowns.

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| Frontend | React 18, Vite 7, JavaScript (ES Modules), React Router DOM v6, Axios, Tailwind CSS 3, `qrcode`, custom SVG charts |
| Backend | Node.js, Express 4, CommonJS REST API, `cors`, `dotenv`, `jsonwebtoken`, `bcryptjs` |
| Database | MongoDB, Mongoose 8 |
| Testing | Node.js built-in test runner (`node --test`), Supertest, `mongodb-memory-server` |
| Deployment | Vercel (Frontend SPA), Render (Backend API & scheduler), MongoDB Atlas |

## Architecture

```mermaid
flowchart LR
    Browser["React + Vite SPA (Axios)"] -->|"JSON + Cookies / Bearer JWT"| Security["Security MW (Headers, Sanitizer, Rate Limit)"]
    Security --> DB["DB Readiness MW (ensureDbConnection)"]
    DB --> Auth["JWT Auth MW (authMiddleware.js)"]
    Auth --> Services["Controllers & Domain Services"]
    Scheduler["Recurring Scheduler (server.js 60s Tick)"] --> Services
    Services --> MongoDB[("MongoDB")]
```

1. **Client Transport (`frontend/src/services/api.js`):** Keeps access JWTs in memory, sends `withCredentials: true`, executes single-flight `POST /auth/refresh` retries on `401`, and rejects unexpected HTML fallback responses.
2. **Server Pipeline (`backend/app.js`):** Mounts routes at both `/` and `/api`, applies HTTP security headers and recursive `$`-operator sanitization, verifies MongoDB readiness (`ensureDbConnection`), and runs the 60-second recurring scheduler from `backend/server.js`.

## Expense Splitting & Balance Logic

Rupee inputs convert cleanly from strings to integer paise before splitting (`backend/services/splitService.js`):

```js
// Equal remainder distribution: ₹100.00 (10000 paise) / 3 -> [3334, 3333, 3333]
const remainder = amountPaise % memberCount;
const baseShare = (amountPaise - remainder) / memberCount;
```

- **₹900 Example:** **A** pays `90000` paise shared equally among **A**, **B**, and **C** → each owes `30000` paise (`₹300.00`). Balances (`Paid - Share`): **A** `+₹600.00`, **B** `-₹300.00`, **C** `-₹300.00`. Transfers: **B → A (`₹300.00`)** and **C → A (`₹300.00`)**.
- **Exact / Percentage / Shares:** Exact sums validate strictly against `amountPaise`. Percentages (`10000` basis points) and shares use `BigInt` proportional floors with largest-remainder paise distribution.
- **Debt Simplification & Dynamic Derivation:** `calculateWhoPaysWhom` (`backend/services/balanceService.js`) sorts creditors and debtors descending and greedily matches largest balances (`Math.min(creditor, debtor)`). Balances derive dynamically from `Expense` and `Settlement` records so edits/deletes stay consistent.
- **Recurring Deduplication:** The scheduler claims due slots atomically via `findOneAndUpdate({ _id, status: 'ACTIVE', nextRunAt: slot })`, backed by a unique partial index `{ recurringExpense: 1, scheduledFor: 1 }` on `Expense`.

## Database Design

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

| Model | Purpose | Key Constraints & Indexes |
| :--- | :--- | :--- |
| `User` | Account credentials, UI preferences, UPI VPA details | Unique lowercase `email`; `password` (`select: false`) |
| `Group` | Group metadata (`name`, `icon`), creator, member list | Minimum `2` unique `members`; `{ members: 1 }` |
| `Expense` | Expense total (`paise`), payer, date, `splitType`, `splits` | `{ group: 1, expenseDate: -1, createdAt: -1 }`; partial unique `{ recurringExpense: 1, scheduledFor: 1 }` |
| `ExpenseShare` | Per-member owed share (`OWED` or `SETTLED`) | Unique `{ expense: 1, user: 1 }` |
| `Settlement` | Recorded member-to-member settlement transfers | `{ group: 1, createdAt: -1 }` |
| `RecurringExpense` | Daily/weekly/monthly schedule rules and next run date | `{ status: 1, nextRunAt: 1 }` |
| `GroupInvitation` | Shareable invite metadata and status lifecycle | Unique SHA-256 `tokenHash` |
| `PaymentRequest` | Auto-generated debtor payment request and UPI intent URI | Unique `transactionRef` |
| `PaymentTransaction` | Payment attempt & provider/webhook verification audit log | Indexed on `paymentRequest`, `transactionRef`, `providerPaymentId` |
| `RefreshToken` | Rotated refresh session tracking | Unique SHA-256 `tokenHash` |

## API Documentation

Routes are mounted at `/` and `/api`, accept `Authorization: Bearer <token>` or `HttpOnly` cookies, and handle currency in integer paise.

| Module | Method | Route | Purpose | Auth |
| :--- | :--- | :--- | :--- | :--- |
| Health | `GET` | `/health` | Service & DB readiness (`{ status, dbConnected }`) | Public |
| Auth | `POST` | `/auth/register` | Register user & issue JWT + refresh cookies | Public (Rate-limited) |
| Auth | `POST` | `/auth/login` | Authenticate user & issue tokens/cookies | Public (Rate-limited) |
| Auth | `POST` | `/auth/refresh` | Rotate refresh cookie for new access JWT | Refresh Cookie (Rate-limited) |
| Auth | `POST` | `/auth/logout` | Revoke refresh token & clear session cookies | Cookie / Public |
| Auth | `GET` | `/auth/me` | Return authenticated user profile | JWT |
| Users | `GET` | `/users` | List registered users for member selection | JWT |
| Users | `PATCH` | `/users/me/profile` | Update authenticated user's display name | JWT |
| Users | `PATCH` | `/users/me/preferences` | Persist Light/Dark theme & display preferences | JWT |
| Users UPI | `GET`, `PUT`, `DELETE` | `/users/me/payment-settings` | View, link/validate, or remove UPI VPA | JWT |
| Groups | `POST`, `GET` | `/groups` | Create a group (`>= 2` members) or list user groups | JWT |
| Groups | `GET`, `PATCH` | `/groups/:id` | Fetch group ledger (`Member`) or edit name/icon (`Creator`) | Member / Creator |
| Members | `POST` | `/groups/:id/members` | Add a registered user directly to group | Member |
| Members | `DELETE` | `/groups/:id/members/:memberId` | Remove a settled member (`>= 2` remaining) | Creator |
| Expenses | `POST` | `/groups/:id/expenses` | Add expense (`Equal`, `Exact`, `Percentage`, `Shares`) | Member |
| Expenses | `PUT`, `DELETE` | `/groups/:id/expenses/:expenseId` | Edit or delete unpaid expense & recalculate balances | Member |
| Ledger | `GET` | `/groups/:id/expenses/export` | Export group expenses as CSV | Member |
| Settlements | `POST` | `/groups/:id/settlements` | Record settlement & settle optional linked request | Member |
| Invites | `POST`, `GET` | `/invitations` | Create shareable link or list sent/group invitations | JWT / Creator |
| Invites | `GET` | `/invitations/:token` | Preview public invitation status & group info | Public |
| Invites | `POST` | `/invitations/:token/accept` | Accept invitation & join/form group | JWT |
| Invites | `POST` | `/invitations/:id/revoke` | Revoke a pending invitation | Creator |
| Recurring | `GET`, `POST` | `/recurring-expenses` | List or create daily/weekly/monthly schedule | Member |
| Recurring | `PUT`, `DELETE` | `/recurring-expenses/:id` | Edit/pause schedule or delete rule | Member |
| Recurring | `POST` | `/recurring-expenses/:id/stop` | Stop an active recurring schedule | Member |
| Payments | `GET` | `/payments` | Fetch payment KPIs, requests & transaction history | JWT |
| Payments | `POST` | `/payments/requests/from-settlement` | Create/reuse payment request from settlement plan | Member |
| Payments | `POST` | `/payments/requests/:id/initiate` | Initiate UPI intent / optional Razorpay order | Debtor |
| Payments | `POST` | `/payments/requests/:id/cancel` | Cancel an active payment attempt | Member |
| Payments | `POST` | `/payments/verify` | Verify Razorpay payment signature | Debtor |
| Webhooks | `POST` | `/payments/webhooks/razorpay` | Handle signed Razorpay payment webhooks | HMAC Header |
| Insights | `GET` | `/dashboard`, `/analytics`, `/settlements`, `/activity` | KPIs, MoM insights, cross-group settlements & timeline | JWT |

## Project Structure

```text
Splitora/
├── .gitignore                        # Excludes .env*, node_modules, dist, logs, and .mongodb-data
├── backend/
│   ├── app.js, server.js             # Express setup, CORS, security/DB middleware, 60s recurring scheduler
│   ├── config/                       # db.js (Mongoose pool + ensureDbConnection), env.js
│   ├── controllers/, routes/         # HTTP handlers and routes mounted at / and /api
│   ├── middleware/                   # authMiddleware.js, errorMiddleware.js, securityMiddleware.js
│   ├── models/, services/            # 10 Mongoose schemas and domain/calculation services
│   ├── seed/                         # npm run seed CLI (3 local test accounts)
│   └── tests/                        # node --test + Supertest + mongodb-memory-server suites
└── frontend/
    ├── vercel.json                   # SPA rewrites excluding /assets/* and favicon.ico
    ├── public/assets/                # splitora-logo.svg
    └── src/                          # App.jsx, context/, hooks/, pages/, components/, services/, utils/
```

## Installation and Setup

Prerequisites: **Node.js v18+** and **MongoDB** (`127.0.0.1:27017` or MongoDB Atlas).

1. **Clone and set up the backend:**

```bash
git clone https://github.com/pragyagupta5467-create/splitora.git
cd Splitora/backend
npm install
cp .env.example .env   # PowerShell: Copy-Item .env.example .env
npm run seed           # Optional: creates 3 local test accounts (Password123)
npm start              # Starts API and 60s recurring scheduler on port 5000
```

2. **Set up and start the frontend:**

```bash
cd ../frontend
npm install
cp .env.example .env   # PowerShell: Copy-Item .env.example .env
npm run dev            # Starts Vite dev server on http://localhost:5173
```

## Environment Variables

| Service | Variable | Purpose | Required | Placeholder / Default |
| :--- | :--- | :--- | :--- | :--- |
| Backend | `NODE_ENV` | Runtime environment (`development`, `production`, `test`) | Prod | `development` |
| Backend | `PORT` | Express listening port | Optional | `5000` |
| Backend | `MONGODB_URI` | MongoDB connection URI (non-localhost enforced in prod) | Yes (prod) | `mongodb://127.0.0.1:27017/splitora` |
| Backend | `JWT_SECRET` | Secret for signing access JWTs | Yes | Strong random secret |
| Backend | `JWT_REFRESH_SECRET` | Secret for signing refresh JWTs | Recommended | Different strong secret |
| Backend | `JWT_ACCESS_EXPIRES_IN` | Access token lifetime | Optional | `15m` |
| Backend | `JWT_REFRESH_EXPIRES_IN` | Refresh token lifetime | Optional | `7d` |
| Backend | `CLIENT_ORIGIN` | Allowed frontend origin(s) for CORS and invite URLs | Yes (prod) | `http://localhost:5173` |
| Backend | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Optional Razorpay VPA/order/webhook verification keys | Optional | Empty |
| Frontend | `VITE_API_BASE_URL` | Backend API base URL (`https://...` in prod) | Yes (prod) | `/api` |

## Security & Testing

- **Security:** `bcryptjs` password hashes (`select: false`), SHA-256 hashed refresh and invitation tokens, `HttpOnly` cookies (`SameSite=None; Secure` in production), HTTP security headers (`nosniff`, `DENY`, `no-referrer`), `100kb` JSON payload cap, recursive `$`-operator sanitization, and fixed-window IP rate limiting (`30 req/min`) on auth endpoints. `.gitignore` excludes all `.env*` files.
- **Dependency Notes:** `npm audit` reports advisories fixed by major upgrades (`react-router-dom` `7.x`, `mongoose` `9.x`) to evaluate prior to scaling; the auth rate limiter stores counters in process memory (single-instance).
- **Tests:** Run `cd backend && npm test` (latest verified run: **34/34 tests passing across 9 suites** using `node --test`, Supertest, and `mongodb-memory-server`) and `cd frontend && npm run build`.

## Deployment & Project Notes

- **Target Architecture:** Frontend on **Vercel** (`frontend`, `npm run build` → `dist`, SPA rewrites in [vercel.json](frontend/vercel.json)), persistent Node backend on **Render** (`backend`, `npm ci`, `npm start` for the 60s recurring scheduler), and **MongoDB Atlas**. External live deployment has not yet been executed.
- **Future Improvements:** Major-version `mongoose@9` / `react-router-dom@7` upgrades, optional Vercel `/api/*` rewrite for first-party cookies, Redis-backed rate limiting, receipt uploads, email notifications, and multi-currency support.
- **Contributing:** Fork the repo, create a feature branch, verify `npm test` and `npm run build`, keep `.env` files untracked, and submit a pull request.
- **License & Author:** No `LICENSE` file exists yet in the repository root. Built by **Pragya Gupta** ([github.com/pragyagupta5467-create/splitora](https://github.com/pragyagupta5467-create/splitora)).
