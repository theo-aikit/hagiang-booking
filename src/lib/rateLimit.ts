import { createHash } from 'node:crypto'
import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'
import { txFor } from './holds'

export type Limit = { name: string; max: number; windowSeconds: number }

/** Limits for the public routes. Keys are hashed, so IPs and phone numbers are not stored. */
export const LIMITS = {
  bookIp: { name: 'book:ip', max: 10, windowSeconds: 3600 },
  bookPhone: { name: 'book:phone', max: 5, windowSeconds: 86400 },
  lookupIp: { name: 'lookup:ip', max: 20, windowSeconds: 900 },
  lookupCode: { name: 'lookup:code', max: 10, windowSeconds: 3600 },
} satisfies Record<string, Limit>

const hashKey = (limit: Limit, value: string) =>
  `${limit.name}:${createHash('sha256').update(`${process.env.PAYLOAD_SECRET ?? ''}:${limit.name}:${value}`).digest('hex')}`

/**
 * Count one hit and say whether it is still within the limit (fixed window, one atomic upsert).
 * Works across serverless instances because the counter lives in Postgres.
 */
export const hit = async (payload: Payload, limit: Limit, value: string, now = new Date()): Promise<boolean> => {
  const windowStart = new Date(Math.floor(now.getTime() / 1000 / limit.windowSeconds) * limit.windowSeconds * 1000)
  const key = hashKey(limit, value)
  const res = await txFor(payload).execute(sql`
    INSERT INTO "rate_limits" ("key", "window_start", "count")
    VALUES (${key}, ${windowStart.toISOString()}, 1)
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "rate_limits"."window_start" < EXCLUDED."window_start" THEN 1 ELSE "rate_limits"."count" + 1 END,
      "window_start" = greatest("rate_limits"."window_start", EXCLUDED."window_start"),
      "updated_at" = now()
    RETURNING "count"`)
  const count = Number((res.rows[0] as { count: string | number }).count)
  return count <= limit.max
}

/** Client IP as Vercel reports it. Falls back to a shared bucket when unknown. */
export const clientIp = (headers: Headers): string =>
  headers.get('x-real-ip')?.trim() || headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
