// src/app/api/reservations/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { createReservationSchema, parseBody } from '@/lib/schemas'
import {
  createReservation,
  InsufficientStockError,
} from '@/lib/reservation-service'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const parsed = parseBody(createReservationSchema, body)

    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const idempotencyKey = req.headers.get('Idempotency-Key') ?? undefined

    const result = await createReservation({ ...parsed.data, idempotencyKey })

    return NextResponse.json(result.body, { status: result.status })
  } catch (err) {
    if (err instanceof InsufficientStockError) {
      return NextResponse.json(
        { error: 'Not enough stock available for this product at the selected warehouse.' },
        { status: 409 }
      )
    }
    console.error('POST /api/reservations error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
