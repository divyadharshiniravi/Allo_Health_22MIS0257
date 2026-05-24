// src/app/checkout/[id]/page.tsx
'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'

interface ReservationDetail {
  id: string
  productId: string
  productName: string
  productPrice: number
  productImage: string | null
  warehouseId: string
  warehouseName: string
  warehouseLocation: string
  quantity: number
  status: 'PENDING' | 'CONFIRMED' | 'RELEASED'
  expiresAt: string
  createdAt: string
}

function useCountdown(expiresAt: string, status: string) {
  const [secondsLeft, setSecondsLeft] = useState<number>(0)

  useEffect(() => {
    if (status !== 'PENDING') return

    function tick() {
      const diff = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000))
      setSecondsLeft(diff)
    }

    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [expiresAt, status])

  const mins = Math.floor(secondsLeft / 60)
  const secs = secondsLeft % 60
  const isExpired = secondsLeft === 0 && status === 'PENDING'

  return { secondsLeft, mins, secs, isExpired }
}

export default function CheckoutPage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const [reservation, setReservation] = useState<ReservationDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fetchError, setFetchError] = useState<string | null>(null)

  const fetchReservation = useCallback(async () => {
    try {
      const res = await fetch(`/api/reservations/${params.id}`)
      if (!res.ok) throw new Error('Reservation not found')
      const data = await res.json()
      setReservation(data.reservation)
    } catch (e) {
      setFetchError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [params.id])

  useEffect(() => { fetchReservation() }, [fetchReservation])

  const { mins, secs, isExpired } = useCountdown(
    reservation?.expiresAt ?? new Date().toISOString(),
    reservation?.status ?? 'PENDING'
  )

  // Auto-refresh when timer hits zero to sync status from server
  useEffect(() => {
    if (isExpired) {
      const t = setTimeout(fetchReservation, 1500)
      return () => clearTimeout(t)
    }
  }, [isExpired, fetchReservation])

  async function handleConfirm() {
    setActionLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/reservations/${params.id}/confirm`, { method: 'POST' })
      const data = await res.json()
      if (res.status === 410) {
        setError('⏰ ' + (data.error ?? 'Reservation has expired.'))
        await fetchReservation()
        return
      }
      if (!res.ok) {
        setError(data.error ?? 'Something went wrong.')
        return
      }
      setReservation((prev) => prev ? { ...prev, status: 'CONFIRMED' } : prev)
    } finally {
      setActionLoading(false)
    }
  }

  async function handleCancel() {
    setActionLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/reservations/${params.id}/release`, { method: 'POST' })
      if (!res.ok) {
        const data = await res.json()
        setError(data.error ?? 'Something went wrong.')
        return
      }
      setReservation((prev) => prev ? { ...prev, status: 'RELEASED' } : prev)
    } finally {
      setActionLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (fetchError || !reservation) {
    return (
      <div className="max-w-lg mx-auto mt-16 text-center">
        <p className="text-red-600 text-lg mb-4">{fetchError ?? 'Reservation not found.'}</p>
        <button onClick={() => router.push('/')} className="text-indigo-600 underline">
          Back to products
        </button>
      </div>
    )
  }

  const isTerminal = reservation.status !== 'PENDING'

  return (
    <div className="max-w-lg mx-auto">
      <button
        onClick={() => router.push('/')}
        className="text-sm text-gray-500 hover:text-gray-700 mb-6 flex items-center gap-1"
      >
        ← Back to products
      </button>

      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-gray-100">
          <div className="flex items-center justify-between mb-1">
            <h1 className="text-xl font-bold text-gray-900">Checkout</h1>
            <StatusBadge status={reservation.status} />
          </div>
          <p className="text-sm text-gray-400">Reservation #{reservation.id.slice(-8).toUpperCase()}</p>
        </div>

        {/* Product info */}
        <div className="p-6 border-b border-gray-100">
          <div className="flex gap-4">
            {reservation.productImage && (
              <img
                src={reservation.productImage}
                alt={reservation.productName}
                className="w-20 h-20 object-cover rounded-xl border border-gray-100"
              />
            )}
            <div className="flex-1">
              <h2 className="font-semibold text-gray-900">{reservation.productName}</h2>
              <p className="text-sm text-gray-500 mt-0.5">
                📦 {reservation.warehouseName} · {reservation.warehouseLocation}
              </p>
              <p className="text-sm text-gray-500 mt-0.5">Qty: {reservation.quantity}</p>
              <p className="text-lg font-bold text-indigo-600 mt-1.5">
                ₹{(reservation.productPrice * reservation.quantity).toLocaleString('en-IN')}
              </p>
            </div>
          </div>
        </div>

        {/* Countdown */}
        {reservation.status === 'PENDING' && (
          <div className={`p-5 border-b border-gray-100 ${isExpired ? 'bg-red-50' : 'bg-amber-50'}`}>
            <p className={`text-xs font-medium uppercase tracking-wide mb-1 ${isExpired ? 'text-red-600' : 'text-amber-700'}`}>
              {isExpired ? 'Reservation expired' : 'Hold expires in'}
            </p>
            {!isExpired ? (
              <p className="text-3xl font-mono font-bold text-amber-900">
                {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
              </p>
            ) : (
              <p className="text-lg font-semibold text-red-700">
                Your hold has expired. Units returned to stock.
              </p>
            )}
          </div>
        )}

        {/* Terminal states */}
        {reservation.status === 'CONFIRMED' && (
          <div className="p-5 bg-green-50 border-b border-gray-100">
            <p className="text-green-800 font-semibold text-lg">✅ Order confirmed!</p>
            <p className="text-green-700 text-sm mt-0.5">
              Your purchase is complete. Stock has been permanently decremented.
            </p>
          </div>
        )}

        {reservation.status === 'RELEASED' && (
          <div className="p-5 bg-gray-50 border-b border-gray-100">
            <p className="text-gray-700 font-semibold">Reservation released</p>
            <p className="text-gray-500 text-sm mt-0.5">
              The hold has been cancelled and units returned to available stock.
            </p>
          </div>
        )}

        {/* Error banner */}
        {error && (
          <div className="mx-6 mt-4 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
            {error}
          </div>
        )}

        {/* Actions */}
        {!isTerminal && (
          <div className="p-6 flex gap-3">
            <button
              onClick={handleCancel}
              disabled={actionLoading || isExpired}
              className="flex-1 py-3 border border-gray-300 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={handleConfirm}
              disabled={actionLoading || isExpired}
              className="flex-1 py-3 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
            >
              {actionLoading ? 'Processing…' : 'Confirm Purchase'}
            </button>
          </div>
        )}

        {isTerminal && (
          <div className="p-6">
            <button
              onClick={() => router.push('/')}
              className="w-full py-3 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700"
            >
              Back to Products
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    PENDING: 'bg-amber-100 text-amber-800',
    CONFIRMED: 'bg-green-100 text-green-800',
    RELEASED: 'bg-gray-100 text-gray-600',
  }
  const labels: Record<string, string> = {
    PENDING: 'Pending',
    CONFIRMED: 'Confirmed',
    RELEASED: 'Released',
  }
  return (
    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${styles[status] ?? ''}`}>
      {labels[status] ?? status}
    </span>
  )
}
