import { NextResponse, type NextRequest } from 'next/server'
import { checkRange, MAX_ROOM_TYPES, roomCalendars } from '@/lib/availability'
import { getPayloadClient } from '@/lib/payload'

/**
 * GET /api/availability/rooms?ids=1,2&from=YYYY-MM-DD&to=YYYY-MM-DD
 * Public: returns per-night price and units still bookable, never held/sold/total.
 * Unknown, inactive or hidden room types are left out of the response.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams
  const rawIds = (sp.get('ids') ?? '').split(',').filter(Boolean)
  if (!rawIds.length || rawIds.length > MAX_ROOM_TYPES || !rawIds.every((s) => /^\d{1,9}$/.test(s))) {
    return NextResponse.json({ error: `ids must be 1–${MAX_ROOM_TYPES} comma-separated numbers` }, { status: 400 })
  }
  const range = checkRange(sp.get('from'), sp.get('to'))
  if (!range.ok) return NextResponse.json({ error: range.error }, { status: 400 })

  const payload = await getPayloadClient()
  const calendars = await roomCalendars(payload, [...new Set(rawIds.map(Number))], range.from, range.to)
  const roomTypes = Object.fromEntries(
    Object.entries(calendars).map(([id, nights]) => [
      id,
      nights.map(({ day, kind, listPrice, price, available }) => ({ day, kind, listPrice, price, available })),
    ]),
  )
  return NextResponse.json({ from: range.from, to: range.to, roomTypes }, { headers: { 'Cache-Control': 'no-store' } })
}
