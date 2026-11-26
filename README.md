# SeatSure: Event ticket booking with limited seats

Full stack capstone (DE + ASD). Organisers publish events with a fixed seat map,
users book seats, and the database guarantees that **two people can never get
the same seat**, even when they click at the same millisecond.

| Layer | Tech |
|---|---|
| Frontend | React 19 + Vite + React Router (`frontend/`) |
| Backend | Node.js 22 + Express 5 (`backend/`) |
| Database | PostgreSQL 14 + Prisma ORM (migrations, seed, query logging) |
| Auth | JWT access + refresh tokens in httpOnly cookies, bcrypt |

## Run it locally

Prerequisites: Node 18+ and a running PostgreSQL.

```bash
# 1. Backend
cd backend
cp .env.example .env            # then fill DATABASE_URL and the two JWT secrets
npm install
createdb event_booking          # or create it in pgAdmin
npx prisma migrate dev          # creates all tables + constraints
npm run seed                    # demo users, venues, events, seats, bookings
npm run dev                     # API on http://localhost:4000/api/v1

# 2. Frontend (new terminal)
cd frontend
npm install
npm run dev                     # app on http://localhost:5173
```

Demo accounts (password `Password@123` for all):
`admin@demo.com` (ADMIN), `priya@demo.com`, `rahul@demo.com` (ORGANISER),
`alice@demo.com`, `bob@demo.com`, `charan@demo.com`, `divya@demo.com`, `esha@demo.com` (USER).

## Useful commands (from `backend/`)

| Command | What it does |
|---|---|
| `npm run dev` | API with auto-reload, prints every SQL query (`PRISMA_LOG_QUERIES=true`) |
| `npm run seed` | Wipes and re-creates demo data |
| `npm run db:reset` | Drops the DB, re-runs all migrations and the seed |
| `npm run db:studio` | Prisma Studio (browse tables in the browser) |
| `npm run demo:concurrency` | Two users book the **last seat** at the same time: one 201, one 409 |
| `npm run demo:concurrency -- --unsafe` | Same race **without** row locks: the CHECK constraint has to save us |
| `npm run demo:security` | 401 / 403 / ownership / 400 / helmet headers / 429 in one run |
| `psql -d event_booking -f sql/demo_queries.sql` | All DE video queries |
| `psql -d event_booking -f sql/bulk_data.sql` | 100k events so `EXPLAIN ANALYZE` shows index use (re-seed after) |

## Database schema

```mermaid
erDiagram
    users ||--o{ events : "organises (organiser_id)"
    users ||--o{ bookings : "makes"
    users ||--o{ refresh_tokens : "has"
    venues ||--o{ events : "hosts"
    events ||--o{ seats : "has"
    events ||--o{ bookings : "for"
    bookings ||--o{ booking_seats : ""
    seats ||--o{ booking_seats : ""
    bookings ||--o| payments : "paid by (1:1)"

    users { int id PK; varchar email UK; varchar password_hash; Role role; bool is_active }
    venues { int id PK; varchar name; varchar city; int capacity }
    events { int id PK; int venue_id FK; int organiser_id FK; timestamptz starts_at; decimal price; int total_seats; int seats_left "denormalized"; EventStatus status }
    seats { int id PK; int event_id FK; varchar label "UNIQUE(event_id,label)"; SeatStatus status }
    bookings { int id PK; int user_id FK; int event_id FK; BookingStatus status; decimal total_amount; varchar idempotency_key UK }
    booking_seats { int booking_id PK,FK; int seat_id PK,FK; decimal price }
    payments { int id PK; int booking_id FK,UK; decimal amount; PaymentStatus status; varchar transaction_ref UK }
    refresh_tokens { int id PK; int user_id FK; varchar token_hash UK; timestamptz expires_at; timestamptz revoked_at }
```

## REST API (`/api/v1`)

All errors use one format: `{ "error": { "code": "...", "message": "...", "details": [...] } }`.

| Method | URL | Auth | Purpose | Success |
|---|---|---|---|---|
| GET | `/health` | none | DB + server check | 200 |
| POST | `/auth/register` | none (rate-limited) | Sign up (USER or ORGANISER) | 201 |
| POST | `/auth/login` | none (rate-limited) | Log in, sets cookies | 200 |
| POST | `/auth/refresh` | refresh cookie | Rotate tokens | 200 |
| POST | `/auth/logout` | refresh cookie | Revoke + clear cookies | 204 |
| GET | `/auth/me` | user | Current user | 200 |
| GET | `/events?q&city&category&from&to&minPrice&maxPrice&sort&order&page&limit` | none | Filtered, sorted, paginated list (limit capped at 50) | 200 |
| GET | `/events/:id` | none | Event detail | 200 |
| GET | `/events/:id/seats` | none | Seat map | 200 |
| POST | `/events` | ORGANISER/ADMIN | Create event + its seats (status PENDING) | 201 |
| PATCH | `/events/:id` | owner organiser/ADMIN | Edit event | 200 |
| DELETE | `/events/:id` | owner organiser/ADMIN | Cancel event (soft) | 200 |
| GET | `/events/:id/bookings` | owner organiser/ADMIN | Attendee list | 200 |
| GET | `/venues`, `/venues/cities` | none | Venues / cities for filters | 200 |
| POST | `/venues` | ORGANISER/ADMIN | Add venue | 201 |
| POST | `/bookings` (+ optional `Idempotency-Key` header) | user (rate-limited) | Book seats (transaction + row locks) | 201, or 200 on replay |
| GET | `/bookings/me` | user | My bookings | 200 |
| GET | `/bookings/:id` | owner/ADMIN | One booking | 200 |
| PATCH | `/bookings/:id/cancel` | owner/ADMIN | Cancel + refund (transaction) | 200 |
| GET | `/organiser/events` | ORGANISER/ADMIN | My events with booking counts | 200 |
| GET | `/admin/stats`, `/admin/users`, `/admin/events?status=` | ADMIN | Admin panel data | 200 |
| PATCH | `/admin/users/:id`, `/admin/events/:id/status` | ADMIN | Change role/active, approve/reject event | 200 |

Error status codes: 400 validation, 401 not logged in, 402 payment failed,
403 wrong role / not owner, 404 missing, 409 seat taken / duplicate / conflict,
413 body too large, 429 rate limited, 500 unexpected (generic message, no stack).

## Folder structure

```
backend/
  prisma/schema.prisma          data model
  prisma/migrations/            SQL migrations (incl. hand-written CHECK constraints)
  prisma/seed.js                demo data
  src/server.js                 starts HTTP server, graceful shutdown
  src/app.js                    middleware order + route mounting
  src/config/                   env validation, single Prisma client
  src/routes/                   URL -> middleware -> controller
  src/controllers/              HTTP only (status codes, cookies)
  src/services/                 business logic + database access
  src/middleware/               auth, validation, rate limiters, error handler
  src/validators/               zod schemas
  scripts/                      concurrency + security demos
  sql/                          DE demo queries, bulk data
frontend/src/
  api/client.js                 fetch wrapper (cookies, silent refresh)
  context/AuthContext.jsx       logged-in user state
  components/                   Navbar, SeatMap, Pagination, ProtectedRoute
  pages/                        Events, EventDetail, Login, Signup, MyBookings, Organiser, Admin
```
