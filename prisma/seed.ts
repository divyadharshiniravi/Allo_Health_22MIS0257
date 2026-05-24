// prisma/seed.ts
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  console.log('🌱 Seeding database...')

  // Clean slate
  await prisma.reservation.deleteMany()
  await prisma.stockLevel.deleteMany()
  await prisma.product.deleteMany()
  await prisma.warehouse.deleteMany()

  // Warehouses
  const [delhi, mumbai, bangalore] = await Promise.all([
    prisma.warehouse.create({ data: { name: 'Delhi Hub', location: 'New Delhi, India' } }),
    prisma.warehouse.create({ data: { name: 'Mumbai West', location: 'Mumbai, India' } }),
    prisma.warehouse.create({ data: { name: 'Bangalore Tech', location: 'Bengaluru, India' } }),
  ])

  // Products
  const [sneakers, headphones, watch, backpack, keyboard] = await Promise.all([
    prisma.product.create({
      data: {
        name: 'Air Lyte Sneakers',
        description: 'Ultra-lightweight running shoes with responsive foam sole.',
        price: 4999,
        imageUrl: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=400',
      },
    }),
    prisma.product.create({
      data: {
        name: 'SoundWave Pro Headphones',
        description: 'Active noise cancellation, 40hr battery life.',
        price: 8499,
        imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400',
      },
    }),
    prisma.product.create({
      data: {
        name: 'Chrono Series Watch',
        description: 'Stainless steel case, sapphire crystal, 5ATM water resistant.',
        price: 12999,
        imageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=400',
      },
    }),
    prisma.product.create({
      data: {
        name: 'Urban Carry Backpack',
        description: '30L capacity, laptop sleeve, water-resistant nylon.',
        price: 3299,
        imageUrl: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=400',
      },
    }),
    prisma.product.create({
      data: {
        name: 'MechKey 65% Keyboard',
        description: 'Tactile switches, hot-swappable, RGB per-key lighting.',
        price: 6799,
        imageUrl: 'https://images.unsplash.com/photo-1541140532154-b024d705b90a?w=400',
      },
    }),
  ])

  // Stock levels
  const stockData = [
    // Sneakers
    { productId: sneakers.id, warehouseId: delhi.id, totalUnits: 50, reserved: 0 },
    { productId: sneakers.id, warehouseId: mumbai.id, totalUnits: 3, reserved: 0 }, // low stock!
    { productId: sneakers.id, warehouseId: bangalore.id, totalUnits: 25, reserved: 0 },
    // Headphones
    { productId: headphones.id, warehouseId: delhi.id, totalUnits: 1, reserved: 0 }, // scarce!
    { productId: headphones.id, warehouseId: mumbai.id, totalUnits: 15, reserved: 0 },
    { productId: headphones.id, warehouseId: bangalore.id, totalUnits: 8, reserved: 0 },
    // Watch
    { productId: watch.id, warehouseId: delhi.id, totalUnits: 10, reserved: 0 },
    { productId: watch.id, warehouseId: bangalore.id, totalUnits: 5, reserved: 0 },
    // Backpack
    { productId: backpack.id, warehouseId: delhi.id, totalUnits: 100, reserved: 0 },
    { productId: backpack.id, warehouseId: mumbai.id, totalUnits: 80, reserved: 0 },
    { productId: backpack.id, warehouseId: bangalore.id, totalUnits: 60, reserved: 0 },
    // Keyboard
    { productId: keyboard.id, warehouseId: mumbai.id, totalUnits: 2, reserved: 0 }, // scarce!
    { productId: keyboard.id, warehouseId: bangalore.id, totalUnits: 20, reserved: 0 },
  ]

  await prisma.stockLevel.createMany({ data: stockData })

  console.log('✅ Seed complete!')
  console.log(`   Warehouses: 3`)
  console.log(`   Products:   5`)
  console.log(`   Stock rows: ${stockData.length}`)
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
