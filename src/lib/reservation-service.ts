// src/lib/reservation-service.ts
/**
 * Core reservation logic.
 *
 * CONCURRENCY STRATEGY
 * ====================
 * We use a two-layer approach so we're safe whether Redis is present or not:
 *
 * 1. Redis distributed lock (primary): Before touching the DB we acquire a
 *    per-(product, warehouse) lock with a TTL of 5 s. This serialises
 *    concurrent reservation requests at the application layer, preventing
 *    the thundering-herd of simultaneous DB reads followed by conflicting
 *    writes.
 *
 * 2. Postgres CHECK constraint / atomic UPDATE (secondary): The UPDATE that
 *    decrements `reserved` is written so it only succeeds when there is
 *    actually enough stock:
 *
 *      UPDATE StockLevel
 *      SET reserved = reserved + :qty
 *      WHERE productId = :p AND warehouseId = :w
 *        AND (totalUnits - reserved) >= :qty
 *
 *    If rowCount = 0 after the UPDATE, it means another concurrent request
 *    (one that beat the lock race on a Redis-less fallback) consumed the
 *    last units, and we return 409.
 *
 * This means the system is correct under concurrency even without Redis
 * (the DB UPDATE is the final arbiter), but Redis dramatically reduces
 * contention and latency spikes.
 */

import { prisma } from './prisma'
import { acquireLock, releaseLock } from './redis'

export const RESERVATION_TTL_MINUTES = 10

export class InsufficientStockError extends Error {
  constructor() {
    super('Not enough stock available')
    this.name = 'InsufficientStockError'
  }
}

export class ReservationExpiredError extends Error {
  constructor() {
    super('Reservation has expired')
    this.name = 'ReservationExpiredError'
  }
}

export class ReservationNotFoundError extends Error {
  constructor() {
    super('Reservation not found')
    this.name = 'ReservationNotFoundError'
  }
}

// ---------------------------------------------------------------------------
// Create reservation
// ---------------------------------------------------------------------------
export async function createReservation({
  productId,
  warehouseId,
  quantity,
  idempotencyKey,
}: {
  productId: string
  warehouseId: string
  quantity: number
  idempotencyKey?: string
}) {
  // --- Idempotency check (bonus) ---
  if (idempotencyKey) {
    const existing = await prisma.idempotencyRecord.findUnique({
      where: { key: idempotencyKey },
    })
    if (existing && new Date(existing.expiresAt) > new Date()) {
      return { cached: true, body: JSON.parse(existing.responseBody), status: existing.statusCode }
    }
  }

  const lockKey = `reserve:${productId}:${warehouseId}`
  const lockToken = await acquireLock(lockKey)

  if (!lockToken) {
    // Another process holds the lock — return 409 immediately rather than queuing.
    // (In practice you could retry a couple of times with a short sleep.)
    throw new InsufficientStockError()
  }

  try {
    // Atomic: increment reserved only if enough stock exists.
    // executeRaw returns the number of affected rows.
    const affected = await prisma.$executeRaw`
      UPDATE "StockLevel"
      SET reserved = reserved + ${quantity}
      WHERE "productId" = ${productId}
        AND "warehouseId" = ${warehouseId}
        AND ("totalUnits" - reserved) >= ${quantity}
    `

    if (affected === 0) {
      throw new InsufficientStockError()
    }

    const expiresAt = new Date(Date.now() + RESERVATION_TTL_MINUTES * 60 * 1000)

    const reservation = await prisma.reservation.create({
      data: {
        productId,
        warehouseId,
        quantity,
        status: 'PENDING',
        expiresAt,
        idempotencyKey: idempotencyKey ?? null,
      },
      include: {
        product: { select: { name: true } },
        warehouse: { select: { name: true } },
      },
    })

    const responseBody = {
      reservation: formatReservation(reservation),
    }

    // Store idempotency record
    if (idempotencyKey) {
      await prisma.idempotencyRecord.upsert({
        where: { key: idempotencyKey },
        create: {
          key: idempotencyKey,
          responseBody: JSON.stringify(responseBody),
          statusCode: 201,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 h
        },
        update: {},
      })
    }

    return { cached: false, body: responseBody, status: 201 }
  } finally {
    await releaseLock(lockKey, lockToken)
  }
}

// ---------------------------------------------------------------------------
// Confirm reservation
// ---------------------------------------------------------------------------
export async function confirmReservation(id: string) {
  const reservation = await prisma.reservation.findUnique({ where: { id } })

  if (!reservation) throw new ReservationNotFoundError()
  if (reservation.status === 'RELEASED') throw new ReservationExpiredError()
  if (reservation.status === 'CONFIRMED') return { reservation } // idempotent

  // Check expiry
  if (new Date() > reservation.expiresAt) {
    // Lazily release: decrement reserved, mark released
    await releaseExpiredReservation(reservation)
    throw new ReservationExpiredError()
  }

  // Confirm: move reserved → permanently decremented (totalUnits goes down, reserved back to 0)
  await prisma.$transaction([
    prisma.$executeRaw`
      UPDATE "StockLevel"
      SET "totalUnits" = "totalUnits" - ${reservation.quantity},
          reserved     = reserved     - ${reservation.quantity}
      WHERE "productId"   = ${reservation.productId}
        AND "warehouseId" = ${reservation.warehouseId}
    `,
    prisma.reservation.update({
      where: { id },
      data: { status: 'CONFIRMED' },
    }),
  ])

  const updated = await prisma.reservation.findUnique({
    where: { id },
    include: { product: { select: { name: true } }, warehouse: { select: { name: true } } },
  })

  return { reservation: formatReservation(updated!) }
}

// ---------------------------------------------------------------------------
// Release reservation
// ---------------------------------------------------------------------------
export async function releaseReservation(id: string) {
  const reservation = await prisma.reservation.findUnique({ where: { id } })

  if (!reservation) throw new ReservationNotFoundError()
  if (reservation.status !== 'PENDING') {
    // Already confirmed or released — nothing to do
    return { reservation }
  }

  await releaseExpiredReservation(reservation)

  const updated = await prisma.reservation.findUnique({
    where: { id },
    include: { product: { select: { name: true } }, warehouse: { select: { name: true } } },
  })

  return { reservation: formatReservation(updated!) }
}

// ---------------------------------------------------------------------------
// Expiry cleanup (called by cron or lazily)
// ---------------------------------------------------------------------------
export async function releaseExpiredReservations() {
  const expired = await prisma.reservation.findMany({
    where: { status: 'PENDING', expiresAt: { lt: new Date() } },
  })

  for (const r of expired) {
    await releaseExpiredReservation(r)
  }

  return expired.length
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------
async function releaseExpiredReservation(reservation: {
  id: string
  productId: string
  warehouseId: string
  quantity: number
}) {
  await prisma.$transaction([
    prisma.$executeRaw`
      UPDATE "StockLevel"
      SET reserved = GREATEST(reserved - ${reservation.quantity}, 0)
      WHERE "productId"   = ${reservation.productId}
        AND "warehouseId" = ${reservation.warehouseId}
    `,
    prisma.reservation.update({
      where: { id: reservation.id },
      data: { status: 'RELEASED' },
    }),
  ])
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function formatReservation(r: any) {
  return {
    id: r.id,
    productId: r.productId,
    productName: r.product?.name ?? '',
    warehouseId: r.warehouseId,
    warehouseName: r.warehouse?.name ?? '',
    quantity: r.quantity,
    status: r.status,
    expiresAt: r.expiresAt,
    createdAt: r.createdAt,
  }
}
