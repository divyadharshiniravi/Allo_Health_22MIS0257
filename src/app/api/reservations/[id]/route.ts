// src/app/api/reservations/[id]/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const reservation = await prisma.reservation.findUnique({
      where: { id: params.id },
      include: {
        product: { select: { name: true, price: true, imageUrl: true } },
        warehouse: { select: { name: true, location: true } },
      },
    })

    if (!reservation) {
      return NextResponse.json({ error: 'Reservation not found' }, { status: 404 })
    }

    return NextResponse.json({
      reservation: {
        id: reservation.id,
        productId: reservation.productId,
        productName: reservation.product.name,
        productPrice: reservation.product.price,
        productImage: reservation.product.imageUrl,
        warehouseId: reservation.warehouseId,
        warehouseName: reservation.warehouse.name,
        warehouseLocation: reservation.warehouse.location,
        quantity: reservation.quantity,
        status: reservation.status,
        expiresAt: reservation.expiresAt,
        createdAt: reservation.createdAt,
      },
    })
  } catch (err) {
    console.error('GET /api/reservations/[id] error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
