// src/lib/schemas.ts
import { z } from 'zod'

export const createReservationSchema = z.object({
  productId: z.string().min(1, 'productId is required'),
  warehouseId: z.string().min(1, 'warehouseId is required'),
  quantity: z.number().int().min(1, 'quantity must be at least 1').max(100),
})

export type CreateReservationInput = z.infer<typeof createReservationSchema>

// Helper to parse & return typed errors
export function parseBody<T>(schema: z.ZodSchema<T>, body: unknown):
  | { success: true; data: T }
  | { success: false; error: string } {
  const result = schema.safeParse(body)
  if (!result.success) {
    return {
      success: false,
      error: result.error.issues.map((i) => i.message).join(', '),
    }
  }
  return { success: true, data: result.data }
}
