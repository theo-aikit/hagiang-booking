import { NextResponse, type NextRequest } from 'next/server'
import { checkRange, MAX_ROOM_TYPES, roomCalendars } from '@/lib/availability'
import { getPayloadClient } from '@/lib/payload'
import { clientIp, hit, LIMITS } from '@/lib/rateLimit'
import { shownUnits } from '@/lib/pricing'

/**
 * GET /api/availability/rooms?ids=1,2&from=YYYY-MM-DD&to=YYYY-MM-DD
 * Public: returns per-night price and units still bookable (capped at 5), never held/sold/total.
 * Unknown, inactive or hidden room types are left out of the response.
 */
export async function GET(req: NextRequest) {
  const payload = await getPayloadClient()
  if (!(await hit(payload, LIMITS.availabilityIp, clientIp(req.headers)))) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 })
  }
  const sp = req.nextUrl.searchParams
  const rawIds = (sp.get('ids') ?? '').split(',').filter(Boolean)
  if (!rawIds.length || rawIds.length > MAX_ROOM_TYPES || !rawIds.every((s) => /^\d{1,9}$/.test(s))) {
    return NextResponse.json({ error: `ids must be 1–${MAX_ROOM_TYPES} comma-separated numbers` }, { status: 400 })
  }
  const range = checkRange(sp.get('from'), sp.get('to'))
  if (!range.ok) return NextResponse.json({ error: range.error }, { status: 400 })

  const calendars = await roomCalendars(payload, [...new Set(rawIds.map(Number))], range.from, range.to)
  const roomTypes = Object.fromEntries(
    Object.entries(calendars).map(([id, nights]) => [
      id,
      // available is capped (SHOWN_UNITS_CAP): 5 means "5 or more".
      nights.map(({ day, kind, listPrice, price, available }) => ({ day, kind, listPrice, price, available: shownUnits(available) })),
    ]),
  )
  return NextResponse.json({ from: range.from, to: range.to, roomTypes }, { headers: { 'Cache-Control': 'no-store' } })
}
