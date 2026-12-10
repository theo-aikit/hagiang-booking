import type { NextRequest } from 'next/server'
import { CODE_RE, lookupBooking } from '@/lib/lookup'
import { getPayloadClient } from '@/lib/payload'
import { json, readJson } from '@/lib/publicPost'
import { clientIp, hit, LIMITS } from '@/lib/rateLimit'

/**
 * POST /api/booking/lookup { code, phone }: a guest's own booking.
 * Both must match; any mismatch answers the same 404. Partner bank details and VietQR appear
 * only while the booking is deposit_pending, and only for partners in that booking.
 * POST (not GET) so the phone number never lands in URLs, logs or browser history.
 */
export async function POST(req: NextRequest) {
  const read = await readJson(req)
  if (!read.ok) return read.res
  const payload = await getPayloadClient()
  const ip = clientIp(req.headers)
  if (!(await hit(payload, LIMITS.lookupIp, ip))) return json({ error: 'rate_limited' }, 429)
  const { code, phone } = (read.body ?? {}) as { code?: unknown; phone?: unknown }
  const norm = typeof code === 'string' ? code.trim().toUpperCase() : ''
  if (!CODE_RE.test(norm)) return json({ error: 'not_found' }, 404)
  // Per code and IP, so someone who saw a code cannot lock its owner out of their own booking.
  if (!(await hit(payload, LIMITS.lookupCode, `${norm}|${ip}`))) return json({ error: 'rate_limited' }, 429)
  const booking = await lookupBooking(payload, norm, phone)
  return booking ? json({ booking }) : json({ error: 'not_found' }, 404)
}
