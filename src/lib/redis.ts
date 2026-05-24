// src/lib/redis.ts
import Redis from 'ioredis'

const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined
}

function createRedisClient() {
  if (!process.env.REDIS_URL) {
    console.warn('⚠️  REDIS_URL not set — distributed locking disabled (not safe for multi-instance)')
    return null
  }
  const client = new Redis(process.env.REDIS_URL, {
    maxRetriesPerRequest: 3,
    lazyConnect: true,
  })
  client.on('error', (err) => console.error('Redis error:', err))
  return client
}

export const redis = globalForRedis.redis ?? createRedisClient()

if (process.env.NODE_ENV !== 'production' && redis) {
  globalForRedis.redis = redis
}

// ---------------------------------------------------------------------------
// Distributed lock helpers (simple SET NX + PX pattern — good enough for
// single-leader Redis; use Redlock for multi-node setups)
// ---------------------------------------------------------------------------

const LOCK_TTL_MS = 5000 // 5 s max hold time

export async function acquireLock(key: string): Promise<string | null> {
  if (!redis) return 'no-redis' // fallback: no lock (single instance only)
  const token = `${Date.now()}-${Math.random()}`
  const result = await redis.set(`lock:${key}`, token, 'PX', LOCK_TTL_MS, 'NX')
  return result === 'OK' ? token : null
}

export async function releaseLock(key: string, token: string): Promise<void> {
  if (!redis || token === 'no-redis') return
  // Lua script ensures we only delete our own lock
  const script = `
    if redis.call("GET", KEYS[1]) == ARGV[1] then
      return redis.call("DEL", KEYS[1])
    else
      return 0
    end
  `
  await redis.eval(script, 1, `lock:${key}`, token)
}
