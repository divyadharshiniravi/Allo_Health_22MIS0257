// src/types/index.ts

export type ReservationStatus = 'PENDING' | 'CONFIRMED' | 'RELEASED'

export interface Warehouse {
  id: string
  name: string
  location: string
  createdAt: string
}

export interface StockLevel {
  warehouseId: string
  warehouseName: string
  warehouseLocation: string
  totalUnits: number
  reserved: number
  available: number // totalUnits - reserved
}

export interface Product {
  id: string
  name: string
  description: string | null
  imageUrl: string | null
  price: number
  stockLevels: StockLevel[]
  createdAt: string
}

export interface Reservation {
  id: string
  productId: string
  productName: string
  warehouseId: string
  warehouseName: string
  quantity: number
  status: ReservationStatus
  expiresAt: string
  createdAt: string
}

// API request/response shapes
export interface CreateReservationRequest {
  productId: string
  warehouseId: string
  quantity: number
}

export interface CreateReservationResponse {
  reservation: Reservation
}

export interface ApiError {
  error: string
  code?: string
}
