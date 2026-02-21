# Calendify

A simplified Calendly-style scheduling system.
Hosts create availability windows, share booking links, and guests book time slots.

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                          PRODUCTION                                  │
│                                                                      │
│   Browser / Mobile                                                   │
│       │                                                              │
│       ▼  HTTP :80                                                    │
│  ┌─────────────────────────────────────┐                            │
│  │         Nginx (Docker)              │                            │
│  │   • Serves React SPA (static)       │                            │
│  │   • Proxies /api/* → backend:5000   │                            │
│  │   • Gzip + asset caching            │                            │
│  │   • SPA fallback (index.html)       │                            │
│  └────────────┬────────────────────────┘                            │
│               │ /api/*                                               │
│               ▼ HTTP :5000                                           │
│  ┌─────────────────────────────────────┐                            │
│  │     Express API (Docker)            │                            │
│  │                                     │                            │
│  │  Middleware stack:                  │                            │
│  │   Request ID → Helmet → CORS        │                            │
│  │   → Morgan/Winston → Rate Limiter   │                            │
│  │   → Routes → Error Handler         │                            │
│  │                                     │                            │
│  │  Route groups:                      │                            │
│  │   POST  /api/auth/register          │                            │
│  │   POST  /api/auth/login             │                            │
│  │   POST  /api/auth/refresh           │                            │
│  │   POST  /api/auth/logout            │                            │
│  │   GET   /api/availability/my        │                            │
│  │   POST  /api/availability           │                            │
│  │   DELETE /api/availability/:id      │                            │
│  │   GET   /api/booking-links          │                            │
│  │   POST  /api/booking-links          │                            │
│  │   DELETE /api/booking-links/:id     │                            │
│  │   GET   /api/public/:token          │                            │
│  │   GET   /api/public/:token/slots    │                            │
│  │   POST  /api/public/:token/book     │                            │
│  │   GET   /api/health                 │                            │
│  └────────────┬────────────────────────┘                            │
│               │ mysql2/promise pool                                  │
│               ▼ TCP :3306                                            │
│  ┌─────────────────────────────────────┐                            │
│  │     MySQL 8.0 (Docker)              │                            │
│  │                                     │                            │
│  │  Tables:                            │                            │
│  │   users          (host accounts)    │                            │
│  │   availability   (time windows)     │                            │
│  │   booking_links  (shareable URLs)   │                            │
│  │   bookings       (confirmed appts)  │                            │
│  │   refresh_tokens (JWT rotation)     │                            │
│  │                                     │                            │
│  │  Safety features:                   │                            │
│  │   BEFORE INSERT/UPDATE triggers     │                            │
│  │   SELECT … FOR UPDATE locking       │                            │
│  │   Comprehensive composite indexes   │                            │
│  └─────────────────────────────────────┘                            │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘

DEVELOPMENT (no Docker for frontend)
  npm run dev (Vite :5173) ──proxy /api──► node server.js (:5000) ──► MySQL
```

---

## Tech Stack

| Layer      | Technology                                      |
|------------|-------------------------------------------------|
| Frontend   | React 18 · Vite · React Router · react-hook-form · Yup · Axios |
| Backend    | Node.js 20 · Express 4 · JWT (access + refresh) · Joi |
| Database   | MySQL 8.0 · InnoDB · triggers · stored procedure |
| Security   | Helmet · CORS · bcryptjs · express-rate-limit   |
| Logging    | Winston · Morgan                                |
| Testing    | Jest · Supertest                                |
| Container  | Docker · Nginx                                  |

---

## Prerequisites

- Node.js ≥ 18
- npm ≥ 9
- MySQL 8.0 (local) **or** Docker + Docker Compose

---

## Quick Start — Local Development

### 1. Clone and install

```bash
git clone <repo-url>
cd Calendify

# Install backend dependencies (includes winston, morgan, jest, supertest)
cd backend && npm install && cd ..

# Install frontend dependencies
cd frontend && npm install && cd ..
```

### 2. Set up environment variables

```bash
# Backend
cp backend/.env.example backend/.env
# Edit backend/.env — set DB_PASSWORD, JWT_SECRET at minimum

# Frontend
cp frontend/.env.example frontend/.env
# Default VITE_API_URL=/api works with the Vite proxy
```

**Required backend vars:**

| Variable          | Description                              | Example                    |
|-------------------|------------------------------------------|----------------------------|
| `DB_HOST`         | MySQL host                               | `localhost`                |
| `DB_PORT`         | MySQL port                               | `3306`                     |
| `DB_USER`         | MySQL user                               | `root`                     |
| `DB_PASSWORD`     | MySQL password                           | `yourpassword`             |
| `DB_NAME`         | Database name                            | `calendify`                |
| `JWT_SECRET`      | Secret for signing JWTs (min 32 chars)   | *(generate — see below)*   |
| `PORT`            | Express port                             | `5000`                     |
| `NODE_ENV`        | `development` / `production` / `test`    | `development`              |
| `CLIENT_ORIGIN`   | Allowed CORS origin(s), comma-separated  | `http://localhost:5173`    |
| `LOG_LEVEL`       | Winston log level                        | `debug`                    |

Generate a secure JWT secret:
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### 3. Create the database

```bash
mysql -u root -p < database/schema.sql
```

### 4. Start the backend

```bash
cd backend
npm run dev          # nodemon — auto-reloads on save
```

### 5. Start the frontend

```bash
cd frontend
npm run dev          # Vite dev server — proxies /api → localhost:5000
```

Open [http://localhost:5173](http://localhost:5173).

---

## Testing

```bash
cd backend

npm test             # run all tests once
npm run test:watch   # watch mode (re-runs on file save)
npm run test:cov     # generate coverage report in backend/coverage/
```

### Test structure

```
backend/__tests__/
  utils/
    slotGenerator.test.js    # unit tests — pure functions, no DB
  middleware/
    errorHandler.test.js     # unit tests — mock req/res/next
  routes/
    auth.test.js             # integration tests — mock mysql2 pool + bcrypt
```

All tests mock the database and logger — no running MySQL instance required.

---

## Docker — Development

Run MySQL + backend in Docker while keeping the Vite dev server local:

```bash
# Copy and fill in backend/.env first
docker compose up -d

# Tail logs
docker compose logs -f backend

# Stop and remove
docker compose down -v
```

The backend is available at [http://localhost:5000/api/health](http://localhost:5000/api/health).

---

## Docker — Production Deployment

### 1. Create a production `.env` file in the repo root

```bash
cat > .env.prod << 'EOF'
DB_ROOT_PASSWORD=<strong-root-password>
DB_NAME=calendify
DB_USER=calendify
DB_PASSWORD=<strong-db-password>
JWT_SECRET=<64-byte-hex-string>
CLIENT_ORIGIN=https://yourdomain.com
EOF
```

### 2. Build and start all services

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```

This starts:
- `mysql` — MySQL 8.0, schema loaded automatically on first boot
- `backend` — Express API, waits for MySQL health check
- `frontend` — React SPA served by Nginx, proxies `/api/*` to backend

### 3. Verify

```bash
# Check all containers are healthy
docker compose -f docker-compose.prod.yml ps

# Backend health
curl http://localhost/api/health

# Tail all logs
docker compose -f docker-compose.prod.yml logs -f
```

### 4. Updates (zero-downtime pattern)

```bash
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d --build --no-deps backend frontend
```

---

## Security Checklist

| Control                        | Implementation                                      |
|-------------------------------|-----------------------------------------------------|
| Security headers               | `helmet()` — CSP, HSTS, X-Frame-Options, etc.       |
| CORS                           | Explicit origin allowlist; credentials: true        |
| JWT access tokens              | Short-lived (15 min), HS256, verified on each request |
| JWT refresh tokens             | Long-lived (7 days), SHA-256 hashed before DB store  |
| Password hashing               | bcrypt cost factor 12                               |
| Rate limiting — global         | 100 req / 15 min per IP                             |
| Rate limiting — auth           | 10 req / 15 min per IP (skips successful requests)  |
| Body size limit                | 10 kb (guards large-payload DoS)                    |
| Input validation               | Joi on every write endpoint; unknown fields stripped |
| SQL injection                  | Parameterised queries via mysql2 `execute()`        |
| Double-booking                 | `SELECT … FOR UPDATE` + app check + DB trigger      |
| Stack traces in responses      | Only in `NODE_ENV=development`                      |
| Secrets in repo                | `.env` files are gitignored                         |
| Non-root container user        | `appuser` in backend Dockerfile                     |

---

## API Reference Summary

### Authentication

| Method | Path                  | Auth | Description                      |
|--------|-----------------------|------|----------------------------------|
| POST   | /api/auth/register    | —    | Create account, get tokens       |
| POST   | /api/auth/login       | —    | Get access + refresh token       |
| POST   | /api/auth/refresh     | —    | Exchange refresh for new access  |
| POST   | /api/auth/logout      | —    | Revoke refresh token             |

### Availability (host, JWT required)

| Method | Path                       | Description                |
|--------|----------------------------|----------------------------|
| GET    | /api/availability/my       | List host's slots          |
| POST   | /api/availability          | Create availability window |
| DELETE | /api/availability/:id      | Soft-delete a window       |

### Booking Links (host, JWT required)

| Method | Path                       | Description                |
|--------|----------------------------|----------------------------|
| GET    | /api/booking-links         | List active links          |
| POST   | /api/booking-links         | Generate a booking link    |
| DELETE | /api/booking-links/:id     | Revoke a link              |

### Public (guest, no auth)

| Method | Path                            | Description                |
|--------|---------------------------------|----------------------------|
| GET    | /api/public/:token              | Resolve link → availability |
| GET    | /api/public/:token/slots?date=  | Available time slots        |
| POST   | /api/public/:token/book         | Create a booking            |

### Utility

| Method | Path          | Description              |
|--------|---------------|--------------------------|
| GET    | /api/health   | Service health check     |

---

## Logging

All logs go through **Winston**:

- **Development** — coloured human-readable text to stdout
- **Production** — JSON lines to stdout + `logs/error.log` + `logs/combined.log`

Every log entry includes `requestId` (from `X-Request-ID` header) for tracing a request across log lines.

Log levels: `error` → `warn` → `info` → `http` → `debug`

Set `LOG_LEVEL=debug` to see all SQL queries and request details in development.

---

## Database Schema

Five tables, all InnoDB:

```
users ──────────────< availability ──────< booking_links
                                                  │
                                                  └───< bookings
                                                            │
users ─────────────────────────────────────────────────────┘

refresh_tokens >──── users
```

Key safety features already in the schema:
- **Composite indexes** on all common query patterns
- **`BEFORE INSERT` trigger** `trg_prevent_double_booking` — final DB-level guard
- **`SELECT … FOR UPDATE`** in `publicService.book()` — serialises concurrent requests
- **Stored procedure** `sp_create_booking` — atomic alternative for direct DB access
- **Check constraints** on time ordering and buffer values

---

## Scalability Notes

- **Stateless API** — JWTs carry identity; any instance can verify any request
- **Connection pool** — 10 connections shared across concurrent requests; increase `connectionLimit` as needed
- **Rate limiter** — uses in-memory store by default; swap to [rate-limit-redis](https://github.com/express-rate-limit/rate-limit-redis) for multi-instance deployments
- **Booking concurrency** — `SELECT … FOR UPDATE` row lock serialises concurrent booking attempts for the same slot
- **Frontend** — served as static files from Nginx; scales to any CDN

---

## Project Structure

```
Calendify/
├── backend/
│   ├── server.js               Entry point (graceful shutdown)
│   ├── src/
│   │   ├── app.js              Express factory (middleware + routes)
│   │   ├── config/
│   │   │   ├── db.js           MySQL connection pool
│   │   │   ├── env.js          Env validation
│   │   │   └── logger.js       Winston logger
│   │   ├── middleware/
│   │   │   ├── auth.js         JWT guard (hard + soft)
│   │   │   ├── errorHandler.js Centralised error formatter
│   │   │   ├── rateLimiter.js  Global rate limit
│   │   │   └── authRateLimiter.js Auth-endpoint rate limit
│   │   ├── routes/             Express routers (5 groups)
│   │   ├── controllers/        Thin HTTP handlers
│   │   ├── services/           Business logic + transactions
│   │   ├── models/             Raw SQL query functions
│   │   ├── validations/        Joi schemas
│   │   └── utils/              slotGenerator, linkGenerator, tokenUtils
│   └── __tests__/              Jest tests
│       ├── utils/slotGenerator.test.js
│       ├── middleware/errorHandler.test.js
│       └── routes/auth.test.js
├── frontend/
│   ├── src/
│   │   ├── api/                Axios service modules
│   │   ├── hooks/              Data-fetching hooks
│   │   ├── pages/              Route-level components
│   │   ├── components/         Reusable UI components
│   │   ├── validations/        Yup schemas
│   │   └── utils/              formatDate, constants
│   └── nginx.conf              Production Nginx config
├── database/
│   └── schema.sql              Full schema + triggers + seed data
├── docker-compose.yml          Dev stack (MySQL + backend)
├── docker-compose.prod.yml     Prod stack (MySQL + backend + frontend/Nginx)
└── README.md
```
