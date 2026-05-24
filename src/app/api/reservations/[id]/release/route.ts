// src/app/api/reservations/[id]/release/route.ts
import { NextRequest, NextResponse } from 'next/server'
import {
  releaseReservation,
  ReservationNotFoundError,
} from '@/lib/reservation-service'

export async function POST(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const result = await releaseReservation(params.id)
    return NextResponse.json(result)
  } catch (err) {
    if (err instanceof ReservationNotFoundError) {
      return NextResponse.json({ error: 'Reservation not found' }, { status: 404 })
    }
    console.error('POST /api/reservations/[id]/release error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
