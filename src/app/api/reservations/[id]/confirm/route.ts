// src/app/api/reservations/[id]/confirm/route.ts
import { NextRequest, NextResponse } from 'next/server'
import {
  confirmReservation,
  ReservationExpiredError,
  ReservationNotFoundError,
} from '@/lib/reservation-service'

export async function POST(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const result = await confirmReservation(params.id)
    return NextResponse.json(result)
  } catch (err) {
    if (err instanceof ReservationNotFoundError) {
      return NextResponse.json({ error: 'Reservation not found' }, { status: 404 })
    }
    if (err instanceof ReservationExpiredError) {
      return NextResponse.json(
        { error: 'This reservation has expired. The units have been returned to stock.' },
        { status: 410 }
      )
    }
    console.error('POST /api/reservations/[id]/confirm error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
