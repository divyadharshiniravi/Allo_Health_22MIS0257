// src/app/api/cron/expire-reservations/route.ts
/**
 * Called by Vercel Cron (vercel.json) every minute.
 * Also safe to hit manually for testing.
 *
 * Vercel Cron sends CRON_SECRET in the Authorization header to prevent
 * unauthorized invocations. If CRON_SECRET is not set, the endpoint is
 * open (fine for local dev).
 */
import { NextRequest, NextResponse } from 'next/server'
import { releaseExpiredReservations } from '@/lib/reservation-service'

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (secret) {
    const auth = req.headers.get('Authorization')
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
  }

  try {
    const released = await releaseExpiredReservations()
    return NextResponse.json({ released, timestamp: new Date().toISOString() })
  } catch (err) {
    console.error('Cron error:', err)
    return NextResponse.json({ error: 'Cron failed' }, { status: 500 })
  }
}
