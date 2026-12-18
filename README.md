# Splitora

Splitora is a full-stack group expense sharing web application built for the jStack Full Stack Intern Assessment (INT-03). It helps friends, roommates, and travel groups record shared bills, split costs equally without rounding errors, track who owes whom, and settle balances.

## What the Application Does

When multiple people pay for shared items over time, keeping track of net balances manually gets messy. Splitora keeps a shared ledger per group where users can log expenses, inspect live balances, see simplified settlement suggestions, and invite friends to join a group via shareable links. All monetary values are stored and calculated in integer paise instead of floating-point rupees so remainders are distributed cleanly without losing a single paise.

## Main Features

- User registration and login with bcrypt password hashing, JWT access tokens, and HttpOnly refresh cookies
- Group creation with a minimum of two registered members and optional group icons
- Expense tracking between ₹1 and ₹1,00,000 with deterministic equal splits and live split previews
- Real-time member balance calculation and minimum-transaction "Who Pays Whom" settlement suggestions
- Secure group invitation links (hashed tokens with expiry and revocation) with clipboard copy and WhatsApp sharing
- UPI settings (UPI ID validation without collecting PINs or OTPs), payment request tracking, and QR code intent generation
- Dashboard summaries, monthly and category charts, group CSV export, and light/dark theme switching

## Tech Stack

Frontend: React 18, Vite, JavaScript, Tailwind CSS, Axios, React Router DOM, qrcode

Backend: Node.js, Express, JavaScript, JSON Web Tokens (jsonwebtoken), bcryptjs, cors, dotenv

Database: MongoDB with Mongoose

Testing: Node built-in test runner, Supertest, mongodb-memory-server

## Installation and Setup

Make sure you have Node.js (v18 or later), npm, and a running MongoDB instance (`mongodb://127.0.0.1:27017/splitora`).

1. Clone the repository and open the project folder:

```bash
git clone <your-repository-url>
cd Splitora
```

2. Install backend dependencies and create `backend/.env`:

```bash
cd backend
npm install
cp .env.example .env
```

3. Install frontend dependencies and create `frontend/.env`:

```bash
cd ../frontend
npm install
cp .env.example .env
```

On Windows PowerShell, use `Copy-Item .env.example .env` instead of `cp`.

## Environment Variables

Configure `backend/.env` based on `backend/.env.example`:

- `PORT` - Backend server port (default `5000`)
- `MONGODB_URI` - MongoDB connection URI (default `mongodb://127.0.0.1:27017/splitora`)
- `JWT_SECRET` - Secret used to sign access tokens
- `JWT_REFRESH_SECRET` - Secret used to sign refresh tokens
- `JWT_ACCESS_EXPIRES_IN` - Access token expiration (default `15m`)
- `JWT_REFRESH_EXPIRES_IN` - Refresh token expiration (default `7d`)
- `CLIENT_ORIGIN` - Frontend URL allowed by CORS and invite links (default `http://localhost:5173`)
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` - Optional Razorpay credentials for server-side payment verification (when omitted, direct UPI intents and QR codes still work and requests stay `PENDING` until reconciled)

Configure `frontend/.env` based on `frontend/.env.example`:

- `VITE_API_BASE_URL` - Base API path used by Axios (default `/api`, proxied by Vite to `http://127.0.0.1:5000`)

## Running the Application 

Start the backend from the `backend` folder:

```bash
cd backend
npm start
```

Start the frontend from a second terminal in the `frontend` folder:

```bash
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser.

To run the backend unit and integration test suite:

```bash
cd backend
npm test
```

 ## Seeded Test Accounts

The backend includes a seed script for the three assessment test accounts (`backend/seed/seedUsers.js`). Run it from the `backend` directory when you want local test users created in MongoDB:

```bash
cd backend
npm run seed
```

Seeded accounts (for local development and evaluation only):

- Aarav Sharma: `aarav@splitora.app` / `Password123`
- Priya Patel: `priya@splitora.app` / `Password123`
- Rohan Mehta: `rohan@splitora.app` / `Password123`

You can also register new accounts directly from the sign-up page.

## API Overview

Protected routes require a valid JWT via `Authorization: Bearer <token>` or HttpOnly session cookies.

Authentication and users: `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `GET /users`, `PATCH /users/me/preferences`, and `/users/me/payment-settings`

Groups, expenses, and settlements: `POST /groups`, `GET /groups`, `GET /groups/:id`, `POST /groups/:id/expenses`, `GET /groups/:id/expenses/export`, and `POST /groups/:id/settlements`

Invitations: `POST /invitations`, `GET /invitations`, `GET /invitations/:token`, `POST /invitations/:token/accept`, and `POST /invitations/:id/revoke`

Payments and analytics: `GET /payments`, `/payments/requests/*`, `POST /payments/verify`, `POST /payments/webhooks/razorpay`, `GET /dashboard`, `GET /analytics`, `GET /settlements`, and `GET /activity`

## Author

Pragya Gupta
