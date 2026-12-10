import type { Payload } from 'payload'
import type { BusRoute, Provider } from '@/payload-types'
import { nightsBetween } from './days'
import { availableUnits, type InventoryDay, type NightQuote } from './pricing'
import { busSku, type Direction } from './sku'

export const MAX_BUS_ROUTES = 20
/** Safety cap for listing every route on the search page. */
export const MAX_LISTED_ROUTES = 100

/** A route runs a direction only when it has a departure time for it. */
export const runsDirection = (r: { outboundDeparture?: string | null; returnDeparture?: string | null }, dir: Direction): boolean =>
  Boolean(dir === 'outbound' ? r.outboundDeparture : r.returnDeparture)

type Leg = { direction: Direction; day: string }

/** Public route fields only; seatsPerTrip is staff-only and never selected here. */
export type PublicBusRoute = Pick<
  BusRoute,
  'id' | 'name' | 'origin' | 'destinationName' | 'outboundDeparture' | 'returnDeparture' | 'durationHours' | 'notes' | 'pickupPoints'
> & {
  operator: Pick<Provider, 'id' | 'name' | 'slug' | 'isDemo' | 'depositPercent'>
  cabins: { kind: string; personsPerCabin: number; oneWayPrice: number; roundTripPrice?: number | null }[]
}

/** Active routes of active operators, read with public access. */
export const publicBusRoutes = async (payload: Payload, opts: { ids?: number[]; locale?: 'vi' | 'en' } = {}): Promise<PublicBusRoute[]> => {
  const res = await payload.find({
    collection: 'bus-routes',
    where: opts.ids ? { id: { in: opts.ids } } : {},
    overrideAccess: false,
    limit: opts.ids ? opts.ids.length : MAX_LISTED_ROUTES,
    depth: 1,
    locale: opts.locale,
    sort: 'outboundDeparture',
  })
  return res.docs.map((r) => {
    const op = r.operator as Provider
    return {
      id: r.id,
      name: r.name,
      origin: r.origin,
      destinationName: r.destinationName,
      outboundDeparture: r.outboundDeparture,
      returnDeparture: r.returnDeparture,
      durationHours: r.durationHours,
      notes: r.notes,
      pickupPoints: r.pickupPoints,
      operator: { id: op.id, name: op.name, slug: op.slug, isDemo: op.isDemo, depositPercent: op.depositPercent },
      cabins: (r.cabins ?? []).map((c) => ({
        kind: c.kind,
        personsPerCabin: c.personsPerCabin,
        oneWayPrice: c.oneWayPrice,
        roundTripPrice: c.roundTripPrice,
      })),
    }
  })
}

/** Cabins free per route, cabin kind and leg. Key: `${routeId}:${kind}:${direction}:${day}`. */
export const busLegAvailability = async (
  payload: Payload,
  routes: PublicBusRoute[],
  legs: Leg[],
): Promise<Map<string, number>> => {
  const skus = routes.flatMap((r) =>
    r.cabins.flatMap((c) => legs.filter((l) => runsDirection(r, l.direction)).map((l) => busSku(r.id, c.kind, l.direction))),
  )
  const days = [...new Set(legs.map((l) => l.day))]
  const out = new Map<string, number>()
  if (!skus.length) return out
  const inv = await payload.find({
    collection: 'inventory',
    where: { and: [{ sku: { in: [...new Set(skus)] } }, { day: { in: days } }] },
    overrideAccess: true,
    pagination: false,
    depth: 0,
    select: { sku: true, day: true, total: true, held: true, sold: true, closed: true },
  })
  for (const row of inv.docs) {
    const [, id, kind, direction] = row.sku.split(':')
    out.set(`${id}:${kind}:${direction}:${row.day}`, availableUnits(row))
  }
  return out
}

/** One-way price and cabins free per day for one cabin kind of one route, over [from, to). */
export const busCalendar = async (
  payload: Payload,
  route: PublicBusRoute,
  kind: string,
  direction: Direction,
  from: string,
  to: string,
): Promise<NightQuote[]> => {
  const all = (await busCalendars(payload, [route], direction, from, to))[String(route.id)] ?? {}
  return Object.hasOwn(all, kind) ? all[kind] : []
}

/** Public calendar for many routes in one query: one-way price and cabins free per kind and day. */
export const busCalendars = async (
  payload: Payload,
  routes: PublicBusRoute[],
  direction: Direction,
  from: string,
  to: string,
): Promise<Record<string, Record<string, NightQuote[]>>> => {
  routes = routes.filter((r) => runsDirection(r, direction))
  const skus = routes.flatMap((r) => r.cabins.map((c) => busSku(r.id, c.kind, direction)))
  if (!skus.length) return {}
  const inv = await payload.find({
    collection: 'inventory',
    where: { and: [{ sku: { in: skus } }, { day: { greater_than_equal: from } }, { day: { less_than: to } }] },
    overrideAccess: true,
    pagination: false,
    depth: 0,
    select: { sku: true, day: true, total: true, held: true, sold: true, closed: true },
  })
  const bySku = new Map<string, Map<string, InventoryDay>>()
  for (const row of inv.docs) {
    if (!bySku.has(row.sku)) bySku.set(row.sku, new Map())
    bySku.get(row.sku)!.set(row.day, row)
  }
  const days = nightsBetween(from, to)
  const out: Record<string, Record<string, NightQuote[]>> = {}
  for (const r of routes) {
    out[String(r.id)] = {}
    for (const c of r.cabins) {
      const rows = bySku.get(busSku(r.id, c.kind, direction)) ?? new Map()
      out[String(r.id)][c.kind] = days.map((day) => ({
        day,
        kind: 'weekday' as const,
        listPrice: c.oneWayPrice,
        price: c.oneWayPrice,
        available: availableUnits(rows.get(day)),
      }))
    }
  }
  return out
}
