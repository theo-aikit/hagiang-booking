import { createHash } from 'node:crypto'
import type { Payload } from 'payload'
import { all, NOW } from './d1'
import { onWorkers } from './env'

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
 * Works across Worker instances because the counter lives in D1.
 */
export const hit = async (payload: Payload, limit: Limit, value: string, now = new Date()): Promise<boolean> => {
  const windowStart = new Date(Math.floor(now.getTime() / 1000 / limit.windowSeconds) * limit.windowSeconds * 1000)
  const key = hashKey(limit, value)
  // Payload stores dates as ISO strings, so window starts compare as text.
  const rows = await all<{ count: number }>(
    payload,
    `INSERT INTO "rate_limits" ("key", "window_start", "count", "updated_at", "created_at")
     VALUES (?1, ?2, 1, ${NOW}, ${NOW})
     ON CONFLICT ("key") DO UPDATE SET
       "count" = CASE WHEN "rate_limits"."window_start" < excluded."window_start" THEN 1 ELSE "rate_limits"."count" + 1 END,
       "window_start" = max("rate_limits"."window_start", excluded."window_start"),
       "updated_at" = ${NOW}
     RETURNING "count"`,
    key,
    windowStart.toISOString(),
  )
  const count = Number(rows[0]?.count)
  return count <= limit.max
}

/**
 * Client IP for rate limiting. On Cloudflare Workers only `cf-connecting-ip` counts: Cloudflare sets
 * it to the connecting client and overwrites what the client sent, while any other header
 * (x-real-ip, x-forwarded-for) comes straight from the client and could be used to dodge the limits.
 * In Node (tests, `next start`) the usual proxy headers are read; TRUST_CF_CONNECTING_IP=true makes
 * Node trust `cf-connecting-ip` too. IPv6 addresses are keyed on their /64, since one client usually
 * owns a whole /64.
 */
export const clientIp = (headers: Headers): string => {
  const raw = onWorkers()
    ? headers.get('cf-connecting-ip') || ''
    : (process.env.TRUST_CF_CONNECTING_IP === 'true' ? headers.get('cf-connecting-ip') : null) ||
    headers.get('x-real-ip') ||
    headers.get('x-vercel-forwarded-for')?.split(',')[0] ||
    headers.get('x-forwarded-for')?.split(',')[0] ||
    ''
  const ip = raw.trim().toLowerCase()
  if (!ip) return 'unknown'
  if (!ip.includes(':')) return ip
  const v6 = expandIpv6(ip)
  if (!v6) return ip
  // IPv4-mapped (::ffff:a.b.c.d) is really an IPv4 client.
  if (v6.slice(0, 5).every((g) => g === 0) && v6[5] === 0xffff) return `${v6[6] >> 8}.${v6[6] & 255}.${v6[7] >> 8}.${v6[7] & 255}`
  return `${v6
    .slice(0, 4)
    .map((g) => g.toString(16))
    .join(':')}::/64`
}

/** Eight 16-bit groups of an IPv6 address (with "::" and an embedded IPv4 tail), or null if invalid. */
export const expandIpv6 = (ip: string): number[] | null => {
  let s = ip.replace(/^\[|\]$/g, '').split('%')[0]
  const v4 = s.match(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (v4) {
    const b = v4.slice(1).map(Number)
    if (b.some((x) => x > 255)) return null
    s = `${s.slice(0, v4.index)}${((b[0] << 8) | b[1]).toString(16)}:${((b[2] << 8) | b[3]).toString(16)}`
  }
  const halves = s.split('::')
  if (halves.length > 2) return null
  const part = (x: string) => (x ? x.split(':') : [])
  const head = part(halves[0])
  const tail = halves.length === 2 ? part(halves[1]) : []
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0
  if (fill < 0 || (halves.length === 1 && head.length !== 8)) return null
  const groups = [...head, ...Array(fill).fill('0'), ...tail]
  if (groups.length !== 8 || !groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null
  return groups.map((g) => parseInt(g, 16))
}
