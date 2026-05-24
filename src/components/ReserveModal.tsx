// src/components/ReserveModal.tsx
'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Product } from '@/types'

interface Props {
  product: Product
  onClose: () => void
  onSuccess: () => void
}

export default function ReserveModal({ product, onClose }: Props) {
  const router = useRouter()
  const [selectedWarehouseId, setSelectedWarehouseId] = useState(
    product.stockLevels.find((sl) => sl.available > 0)?.warehouseId ?? ''
  )
  const [quantity, setQuantity] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectedWarehouse = product.stockLevels.find(
    (sl) => sl.warehouseId === selectedWarehouseId
  )
  const maxQty = selectedWarehouse?.available ?? 0

  async function handleReserve() {
    if (!selectedWarehouseId || quantity < 1) return
    setLoading(true)
    setError(null)

    try {
      const res = await fetch('/api/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: product.id,
          warehouseId: selectedWarehouseId,
          quantity,
        }),
      })

      const data = await res.json()

      if (res.status === 409) {
        setError(data.error ?? 'Not enough stock available.')
        return
      }

      if (!res.ok) {
        setError(data.error ?? 'Something went wrong.')
        return
      }

      // Navigate to the checkout page
      router.push(`/checkout/${data.reservation.id}`)
    } catch {
      setError('Network error — please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 text-xl leading-none"
        >
          ✕
        </button>

        <h2 className="text-xl font-semibold text-gray-900 mb-1">Reserve Stock</h2>
        <p className="text-gray-500 text-sm mb-5">{product.name}</p>

        {/* Warehouse selector */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            Warehouse
          </label>
          <div className="space-y-2">
            {product.stockLevels.map((sl) => (
              <label
                key={sl.warehouseId}
                className={`flex items-center justify-between border rounded-lg px-4 py-3 cursor-pointer transition-colors ${
                  sl.available === 0
                    ? 'opacity-50 cursor-not-allowed bg-gray-50'
                    : selectedWarehouseId === sl.warehouseId
                    ? 'border-indigo-500 bg-indigo-50'
                    : 'border-gray-200 hover:border-indigo-300'
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="warehouse"
                    value={sl.warehouseId}
                    disabled={sl.available === 0}
                    checked={selectedWarehouseId === sl.warehouseId}
                    onChange={() => {
                      setSelectedWarehouseId(sl.warehouseId)
                      setQuantity(1)
                    }}
                    className="text-indigo-600"
                  />
                  <div>
                    <p className="text-sm font-medium text-gray-900">{sl.warehouseName}</p>
                    <p className="text-xs text-gray-400">{sl.warehouseLocation}</p>
                  </div>
                </div>
                <span
                  className={`text-xs font-medium ${
                    sl.available === 0 ? 'text-red-500' : 'text-green-600'
                  }`}
                >
                  {sl.available === 0 ? 'Unavailable' : `${sl.available} available`}
                </span>
              </label>
            ))}
          </div>
        </div>

        {/* Quantity */}
        <div className="mb-5">
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            Quantity
          </label>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              disabled={quantity <= 1}
              className="w-9 h-9 border border-gray-300 rounded-lg text-lg leading-none disabled:opacity-40 hover:bg-gray-50"
            >
              −
            </button>
            <span className="text-lg font-semibold w-8 text-center">{quantity}</span>
            <button
              onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
              disabled={quantity >= maxQty}
              className="w-9 h-9 border border-gray-300 rounded-lg text-lg leading-none disabled:opacity-40 hover:bg-gray-50"
            >
              +
            </button>
            <span className="text-sm text-gray-400">max {maxQty}</span>
          </div>
        </div>

        {error && (
          <div className="mb-4 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
            ⚠️ {error}
          </div>
        )}

        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            onClick={handleReserve}
            disabled={loading || !selectedWarehouseId || maxQty === 0}
            className="flex-1 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Reserving…' : 'Reserve Now'}
          </button>
        </div>

        <p className="text-xs text-gray-400 text-center mt-3">
          Reservation holds stock for 10 minutes
        </p>
      </div>
    </div>
  )
}
