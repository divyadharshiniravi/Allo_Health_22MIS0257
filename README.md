# Allo Inventory – Take-Home Exercise

A Next.js 14 app-router application implementing an inventory reservation system for multi-warehouse retail.

---

## Live Demo

> Replace with your deployed URL after Vercel deployment.

---

## Tech Stack

| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js 14 App Router | Required |
| Language | TypeScript (end-to-end) | Type safety, shared schemas |
| ORM | Prisma | Readable schema, excellent migrations |
| Database | Supabase / Neon (Postgres) | Managed, free tier, works with Prisma |
| Locking | Redis (Upstash) via ioredis | Distributed lock for concurrency |
| Validation | Zod | Shared API ↔ form schemas |
| UI | Tailwind CSS | Utility-first, no build complexity |

---

## Running Locally

### 1. Clone & install

```bash
git clone <your-repo-url>
cd allo-inventory
npm install
```

### 2. Set up environment variables

```bash
cp .env.example .env.local
```

Edit `.env.local` and fill in:

- `DATABASE_URL` — Postgres connection string with pooler (Supabase, Neon, or Railway)
- `DIRECT_URL` — Direct Postgres URL (used by Prisma Migrate only)
- `REDIS_URL` — ioredis-compatible URL (Upstash free tier)
- `CRON_SECRET` — Any random string (optional, protects the cron endpoint)

### 3. Run migrations & seed

```bash
npm run db:generate   # generate Prisma client
npm run db:push       # push schema to DB (or use db:migrate for tracked migrations)
npm run db:seed       # seed 3 warehouses, 5 products, stock levels
```

### 4. Start dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## API Reference

| Method | Path | Status codes |
|---|---|---|
| GET | `/api/products` | 200 |
| GET | `/api/warehouses` | 200 |
| POST | `/api/reservations` | 201, 400, 409 |
| GET | `/api/reservations/:id` | 200, 404 |
| POST | `/api/reservations/:id/confirm` | 200, 404, 410 |
| POST | `/api/reservations/:id/release` | 200, 404 |
| GET | `/api/cron/expire-reservations` | 200 (cron only) |

### Reserve — Idempotency (bonus)

Send `Idempotency-Key: <uuid>` on `POST /api/reservations`. Retries within 24 h return the original response without repeating side effects.

---

## Concurrency Approach

This is the core of the exercise. Two layers work together:

### Layer 1 — Redis Distributed Lock (primary)

Before any DB write, we acquire a per-`(productId, warehouseId)` lock using Redis `SET NX PX` with a 5-second TTL. This serialises concurrent requests at the application layer — if two checkout requests arrive simultaneously for the last unit, one acquires the lock and proceeds; the other gets a 409 immediately without wasting a DB round-trip.

After the DB write, the lock is released using a Lua script that ensures we only delete our own lock (prevents a slow process from deleting a lock acquired by another process after our TTL expired).

### Layer 2 — Atomic Postgres UPDATE (safety net)

Even without Redis (or in a race where two processes both read "lock available" simultaneously), the DB update is written to only succeed when stock is genuinely available:

```sql
UPDATE "StockLevel"
SET reserved = reserved + :qty
WHERE "productId" = :p
  AND "warehouseId" = :w
  AND ("totalUnits" - reserved) >= :qty
```

If `rowCount = 0` after this UPDATE, we return 409. This is the final arbiter — correct even in the absence of Redis.

**Why both?** Redis prevents thundering herds (N processes all reading stock=1, all writing). The DB UPDATE is a correctness backstop. Together they give low-latency conflict resolution with guaranteed correctness.

---

## Reservation Expiry

### Production (Vercel Cron)

`vercel.json` schedules `GET /api/cron/expire-reservations` every minute. Vercel Cron calls this endpoint automatically. The handler finds all `PENDING` reservations where `expiresAt < now()`, atomically decrements `reserved` back, and marks them `RELEASED` in a Prisma transaction.

The `CRON_SECRET` env var protects the endpoint from unauthorised invocations (Vercel sends it as a `Bearer` token).

### Lazy Cleanup (also implemented)

When `/api/reservations/:id/confirm` is called on an expired reservation, it detects the expiry, runs the cleanup inline, and returns 410. This means expiry is always enforced at the point of action, even if the cron is delayed.

### Trade-offs

- Vercel Cron has 1-minute granularity — a reservation could be held for up to ~11 minutes in the worst case. Acceptable for most retail flows.
- For stricter timing, you'd use a dedicated background worker (BullMQ + Redis, or pg_cron inside Postgres).

---

## Idempotency (Bonus)

- Client sends `Idempotency-Key: <uuid>` header on `POST /api/reservations`.
- Before creating a reservation, the server checks the `IdempotencyRecord` table for a matching key.
- If found and not expired (24 h TTL), the stored response is returned verbatim — no DB writes, no stock decremented twice.
- If not found, the reservation is created and the response is stored atomically.
- This is stored in Postgres (not Redis) so it survives restarts and works across serverless instances without a Redis dependency.

---

## Trade-offs & What I'd Do Differently

| What | Trade-off | Better with more time |
|---|---|---|
| Cron granularity | 1 min, not 1 sec | pg_cron or a queue-based delayed job |
| Single Redis node | Not HA; use Redlock for multi-node | Upstash Redis has automatic replication |
| No auth | Any user can confirm/release any reservation | Add user sessions; scope reservations to userId |
| Idempotency in Postgres | Simpler but adds a DB query per request | Move to Redis for lower latency |
| No retry on lock failure | Returns 409 immediately if locked | Retry 2–3× with 50 ms sleep |
| No pagination | `/api/products` returns all rows | Cursor pagination for large catalogs |

---

## Project Structure

```
allo-inventory/
├── prisma/
│   ├── schema.prisma       # Data model
│   └── seed.ts             # Seed script
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── products/route.ts
│   │   │   ├── warehouses/route.ts
│   │   │   ├── reservations/
│   │   │   │   ├── route.ts              # POST create
│   │   │   │   └── [id]/
│   │   │   │       ├── route.ts          # GET detail
│   │   │   │       ├── confirm/route.ts  # POST confirm
│   │   │   │       └── release/route.ts  # POST release
│   │   │   └── cron/expire-reservations/route.ts
│   │   ├── checkout/[id]/page.tsx        # Checkout UI
│   │   ├── layout.tsx
│   │   ├── page.tsx                      # Product listing
│   │   └── globals.css
│   ├── components/
│   │   └── ReserveModal.tsx
│   ├── lib/
│   │   ├── prisma.ts                     # Singleton Prisma client
│   │   ├── redis.ts                      # Singleton Redis + lock helpers
│   │   ├── schemas.ts                    # Zod schemas
│   │   └── reservation-service.ts        # Core business logic
│   └── types/index.ts
├── vercel.json                           # Cron config
└── .env.example
```
