import { NextResponse, type NextRequest } from 'next/server'
import { checkRange } from '@/lib/availability'
import { busCalendars, MAX_BUS_ROUTES, publicBusRoutes } from '@/lib/busAvailability'
import { getPayloadClient } from '@/lib/payload'
import { clientIp, hit, LIMITS } from '@/lib/rateLimit'
import { shownUnits } from '@/lib/pricing'

/**
 * GET /api/availability/bus?ids=1,2&direction=outbound|return&from=YYYY-MM-DD&to=YYYY-MM-DD
 * Public: per route and cabin kind, the one-way price per cabin and cabins still bookable
 * (capped at 5) for each departure day. Never held/sold/total or seatsPerTrip.
 * Unknown, inactive or hidden routes are left out of the response.
 */
export async function GET(req: NextRequest) {
  const payload = await getPayloadClient()
  if (!(await hit(payload, LIMITS.availabilityIp, clientIp(req.headers)))) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 })
  }
  const sp = req.nextUrl.searchParams
  const rawIds = (sp.get('ids') ?? '').split(',').filter(Boolean)
  if (!rawIds.length || rawIds.length > MAX_BUS_ROUTES || !rawIds.every((s) => /^\d{1,9}$/.test(s))) {
    return NextResponse.json({ error: `ids must be 1–${MAX_BUS_ROUTES} comma-separated numbers` }, { status: 400 })
  }
  const direction = sp.get('direction')
  if (direction !== 'outbound' && direction !== 'return') {
    return NextResponse.json({ error: 'direction must be outbound or return' }, { status: 400 })
  }
  const range = checkRange(sp.get('from'), sp.get('to'))
  if (!range.ok) return NextResponse.json({ error: range.error }, { status: 400 })

  const routes = await publicBusRoutes(payload, { ids: [...new Set(rawIds.map(Number))] })
  const calendars = await busCalendars(payload, routes, direction, range.from, range.to)
  const out = Object.fromEntries(
    Object.entries(calendars).map(([id, kinds]) => [
      id,
      Object.fromEntries(
        Object.entries(kinds).map(([kind, days]) => [
          kind,
          days.map(({ day, price, available }) => ({ day, price, available: shownUnits(available) })),
        ]),
      ),
    ]),
  )
  return NextResponse.json({ direction, from: range.from, to: range.to, routes: out }, { headers: { 'Cache-Control': 'no-store' } })
}
