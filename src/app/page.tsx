// src/app/page.tsx
'use client'

import { useEffect, useState } from 'react'
import { Product, StockLevel } from '@/types'
import ReserveModal from '@/components/ReserveModal'

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)

  async function fetchProducts() {
    try {
      const res = await fetch('/api/products')
      if (!res.ok) throw new Error('Failed to load products')
      const data = await res.json()
      setProducts(data.products)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchProducts() }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-gray-500">Loading products…</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-red-800">
        <strong>Error:</strong> {error}
      </div>
    )
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Products</h1>
        <p className="text-gray-500 mt-1">Select a product and warehouse to reserve stock.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {products.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            onReserve={() => setSelectedProduct(product)}
          />
        ))}
      </div>

      {selectedProduct && (
        <ReserveModal
          product={selectedProduct}
          onClose={() => setSelectedProduct(null)}
          onSuccess={fetchProducts}
        />
      )}
    </div>
  )
}

function ProductCard({
  product,
  onReserve,
}: {
  product: Product
  onReserve: () => void
}) {
  const totalAvailable = product.stockLevels.reduce((sum, sl) => sum + sl.available, 0)
  const isOutOfStock = totalAvailable === 0
  const isLowStock = totalAvailable > 0 && totalAvailable <= 5

  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
      {product.imageUrl && (
        <div className="aspect-video overflow-hidden bg-gray-100">
          <img
            src={product.imageUrl}
            alt={product.name}
            className="w-full h-full object-cover"
          />
        </div>
      )}
      <div className="p-5">
        <h2 className="text-lg font-semibold text-gray-900 mb-1">{product.name}</h2>
        {product.description && (
          <p className="text-sm text-gray-500 mb-3 line-clamp-2">{product.description}</p>
        )}
        <p className="text-xl font-bold text-indigo-600 mb-4">
          ₹{product.price.toLocaleString('en-IN')}
        </p>

        {/* Stock per warehouse */}
        <div className="space-y-1.5 mb-4">
          {product.stockLevels.map((sl) => (
            <StockBadge key={sl.warehouseId} stock={sl} />
          ))}
          {product.stockLevels.length === 0 && (
            <p className="text-sm text-gray-400 italic">No warehouses configured</p>
          )}
        </div>

        {isLowStock && (
          <p className="text-xs text-amber-600 font-medium mb-3">⚡ Only {totalAvailable} left!</p>
        )}

        <button
          onClick={onReserve}
          disabled={isOutOfStock}
          className={`w-full py-2.5 px-4 rounded-lg font-medium text-sm transition-colors ${
            isOutOfStock
              ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
              : 'bg-indigo-600 text-white hover:bg-indigo-700 active:bg-indigo-800'
          }`}
        >
          {isOutOfStock ? 'Out of Stock' : 'Reserve'}
        </button>
      </div>
    </div>
  )
}

function StockBadge({ stock }: { stock: StockLevel }) {
  const available = stock.available
  const color =
    available === 0
      ? 'bg-red-50 text-red-700 border-red-200'
      : available <= 3
      ? 'bg-amber-50 text-amber-700 border-amber-200'
      : 'bg-green-50 text-green-700 border-green-200'

  return (
    <div className={`flex items-center justify-between text-xs border rounded-md px-2.5 py-1.5 ${color}`}>
      <span className="font-medium">{stock.warehouseName}</span>
      <span>{available === 0 ? 'Out of stock' : `${available} available`}</span>
    </div>
  )
}
