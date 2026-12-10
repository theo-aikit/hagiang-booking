import type { NextRequest } from 'next/server'
import { createBooking, parseBookingRequest } from '@/lib/booking'
import { getPayloadClient } from '@/lib/payload'
import { json, readJson } from '@/lib/publicPost'
import { clientIp, hit, LIMITS } from '@/lib/rateLimit'
import { verifyTurnstile } from '@/lib/turnstile'

/**
 * POST /api/book: public booking request (request-to-book).
 * Body: { locale, name, phone, email?, zalo?, adults, children?, note?, consent: true,
 *         turnstileToken?, lines: [{ kind: 'room', roomTypeId, checkIn, checkOut, quantity }
 *                                 | { kind: 'bus', routeId, cabinKind, trip, direction, day, returnDay?, persons, pickupPoint? }] }
 * Prices come from the database, never from the body. Units are held in one transaction.
 * Responses never include another booking's data: success returns only the new code and totals.
 */
export async function POST(req: NextRequest) {
  const read = await readJson(req)
  if (!read.ok) return read.res
  const payload = await getPayloadClient()
  const ip = clientIp(req.headers)
  if (!(await hit(payload, LIMITS.bookIp, ip))) return json({ error: 'rate_limited' }, 429)

  const parsed = parseBookingRequest(read.body)
  if (!parsed.ok) return json({ error: parsed.error, line: parsed.line }, 400)
  const token = (read.body as { turnstileToken?: unknown }).turnstileToken
  if (!(await verifyTurnstile(token, ip, req.nextUrl.hostname))) return json({ error: 'captcha_failed' }, 400)

  try {
    const result = await createBooking(payload, parsed.input)
    if (!result.ok) return json({ error: result.error, line: result.line }, result.error === 'too_many_open' ? 429 : 409)
    return json(result, 201)
  } catch (err) {
    // Message only: DB error details can echo guest data (e.g. a constraint's key values).
    payload.logger.error(`booking failed: ${err instanceof Error ? err.name : 'error'}`)
    return json({ error: 'server_error' }, 500)
  }
}
