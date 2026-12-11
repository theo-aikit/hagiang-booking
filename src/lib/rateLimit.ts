import { createHash } from 'node:crypto'
import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'
import { txFor } from './holds'

export type Limit = { name: string; max: number; windowSeconds: number }

/** Limits for the public routes. Keys are hashed, so IPs and phone numbers are not stored. */
export const LIMITS = {
  bookIp: { name: 'book:ip', max: 10, windowSeconds: 3600 },
  lookupIp: { name: 'lookup:ip', max: 20, windowSeconds: 900 },
  lookupCode: { name: 'lookup:code', max: 10, windowSeconds: 3600 },
  // Staff auth (issue #2). Login lockout is off (maxLoginAttempts: 0), so this is the brake on
  // password guessing. Keyed on IP only: a per-email limit would let anyone lock a staff member out.
  loginIp: { name: 'login:ip', max: 10, windowSeconds: 60 },
  forgotPasswordIp: { name: 'forgot:ip', max: 5, windowSeconds: 3600 },
  resetPasswordIp: { name: 'reset:ip', max: 10, windowSeconds: 3600 },
  // Anonymous REST/GraphQL reads of collections (the site itself reads through the Local API).
  publicApiIp: { name: 'api:ip', max: 300, windowSeconds: 300 },
  // GET /api/availability/*
  availabilityIp: { name: 'avail:ip', max: 120, windowSeconds: 300 },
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
  const res = await (await txFor(payload)).execute(sql`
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

/**
 * Client IP for rate limiting. Assumes Vercel is the edge: Vercel sets x-real-ip and
 * x-vercel-forwarded-for itself and overwrites what the client sent. If Cloudflare proxies the
 * site, set TRUST_CF_CONNECTING_IP=true so every visitor is not counted as a Cloudflare edge IP.
 * IPv6 addresses are keyed on their /64, since one client usually owns a whole /64.
 */
export const clientIp = (headers: Headers): string => {
  const raw =
    (process.env.TRUST_CF_CONNECTING_IP === 'true' ? headers.get('cf-connecting-ip') : null) ||
    headers.get('x-vercel-forwarded-for')?.split(',')[0] ||
    headers.get('x-real-ip') ||
    headers.get('x-forwarded-for')?.split(',')[0] ||
    ''
  const ip = raw.trim().toLowerCase()
  if (!ip) return 'unknown'
  if (ip.includes(':')) {
    const [head] = ip.split('::')
    const parts = head.split(':').filter(Boolean)
    return `${parts.slice(0, 4).join(':')}::/64`
  }
  return ip
}
