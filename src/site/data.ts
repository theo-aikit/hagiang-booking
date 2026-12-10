import { cache } from 'react'
import type { Where } from 'payload'
import type { Destination, Media, Provider, RoomType } from '@/payload-types'
import { getPayloadClient } from '@/lib/payload'
import type { Locale } from './i18n'
import { quoteBus, tripLegs, type BusQuote } from '@/lib/bus'
import { busLegAvailability, publicBusRoutes, type PublicBusRoute } from '@/lib/busAvailability'
import type { BusSearch } from './busSearch'

/*
 * Every read here runs with public access (overrideAccess: false, no user), so the site shows
 * exactly what an anonymous visitor may see, even when a staff member is logged in.
 */

export type Area = { code: string; name: string; summary?: string | null }

/** Cached per request: layouts, metadata and pages all need the stops. */
export const getLoopAreas = cache(async (locale: Locale): Promise<Area[]> => {
  const payload = await getPayloadClient()
  const res = await payload.find({
    collection: 'destinations',
    where: { slug: { equals: 'ha-giang' } },
    limit: 1,
    depth: 0,
    locale,
    overrideAccess: false,
  })
  const d = res.docs[0] as Destination | undefined
  return (d?.areas ?? []).map((a) => ({ code: a.code, name: a.name, summary: a.summary }))
})

export type HomestayCard = Pick<Provider, 'id' | 'name' | 'slug' | 'area' | 'shortDescription' | 'isDemo'> & {
  image?: Media
  fromPrice?: number
  maxCapacity: number
}

const firstImage = (images: Provider['images']): Media | undefined => {
  const m = images?.find((i): i is Media => typeof i === 'object' && i !== null)
  return m?.url ? m : undefined
}

/** Lowest set nightly price (weekday or weekend) after the web discount. Day overrides are not considered. */
export const fromPrice = (r: Pick<RoomType, 'weekdayPrice' | 'weekendPrice' | 'webDiscount'>) =>
  Math.max(0, Math.min(r.weekdayPrice, r.weekendPrice ?? r.weekdayPrice) - (r.webDiscount ?? 0))

export const listHomestays = async (locale: Locale, area?: string): Promise<HomestayCard[]> => {
  const payload = await getPayloadClient()
  const where: Where = { and: [{ type: { equals: 'homestay' } }, ...(area ? [{ area: { equals: area } }] : [])] }
  const providers = await payload.find({
    collection: 'providers',
    where,
    sort: 'name',
    limit: 100,
    depth: 1,
    locale,
    overrideAccess: false,
    select: { name: true, slug: true, area: true, shortDescription: true, isDemo: true, images: true },
  })
  if (!providers.docs.length) return []
  const rooms = await payload.find({
    collection: 'room-types',
    where: { provider: { in: providers.docs.map((p) => p.id) } },
    pagination: false,
    depth: 0,
    overrideAccess: false,
    select: { provider: true, weekdayPrice: true, weekendPrice: true, webDiscount: true, capacity: true },
  })
  return providers.docs.map((p) => {
    const mine = rooms.docs.filter((r) => r.provider === p.id)
    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      area: p.area,
      shortDescription: p.shortDescription,
      isDemo: p.isDemo,
      image: firstImage(p.images),
      fromPrice: mine.length ? Math.min(...mine.map(fromPrice)) : undefined,
      maxCapacity: mine.length ? Math.max(...mine.map((r) => r.capacity)) : 0,
    }
  })
}

export type HomestayDetail = {
  provider: Provider
  images: Media[]
  rooms: RoomType[]
}

/** Cached per request: generateMetadata and the page share one read. */
export const getHomestay = cache(async (slug: string, locale: Locale): Promise<HomestayDetail | null> => {
  const payload = await getPayloadClient()
  const res = await payload.find({
    collection: 'providers',
    where: { and: [{ slug: { equals: slug } }, { type: { equals: 'homestay' } }] },
    limit: 1,
    depth: 1,
    locale,
    overrideAccess: false,
  })
  const provider = res.docs[0]
  if (!provider) return null
  const rooms = await payload.find({
    collection: 'room-types',
    where: { provider: { equals: provider.id } },
    sort: 'weekdayPrice',
    pagination: false,
    depth: 1,
    locale,
    overrideAccess: false,
  })
  return {
    provider,
    images: (provider.images ?? []).filter((i): i is Media => typeof i === 'object' && i !== null && Boolean(i.url)),
    rooms: rooms.docs.map((r) => ({ ...r, provider: provider.id })),
  }
})

export type BusTripRow = {
  route: PublicBusRoute
  departure: string
  returnDeparture?: string | null
  quotes: BusQuote[]
  /** Cheapest bookable total, for sorting. */
  best?: number
}

/** Bus routes for a search, with a quote per cabin kind. Public access only. */
export const searchBusTrips = async (s: BusSearch, locale: Locale): Promise<BusTripRow[]> => {
  const payload = await getPayloadClient()
  const routes = (await publicBusRoutes(payload, { locale })).filter((r) =>
    s.trip === 'round_trip' ? r.outboundDeparture && r.returnDeparture : s.dir === 'outbound' ? r.outboundDeparture : r.returnDeparture,
  )
  const legs = tripLegs(s.trip, s.dir, s.day, s.ret)
  const avail = await busLegAvailability(payload, routes, legs)
  const rows = routes.map((route) => {
    const quotes = route.cabins
      .filter((c) => !s.kind || c.kind === s.kind)
      .map((c) => quoteBus(c, s.trip, s.n, legs.map((l) => avail.get(`${route.id}:${c.kind}:${l.direction}:${l.day}`) ?? 0)))
    const bookable = quotes.filter((q) => q.bookable).map((q) => q.total)
    return {
      route,
      departure: (s.trip === 'one_way' && s.dir === 'return' ? route.returnDeparture : route.outboundDeparture) ?? '',
      returnDeparture: s.trip === 'round_trip' ? route.returnDeparture : undefined,
      quotes,
      best: bookable.length ? Math.min(...bookable) : undefined,
    }
  })
  rows.sort((a, b) =>
    s.sort === 'price'
      ? (a.best ?? Infinity) - (b.best ?? Infinity) || a.departure.localeCompare(b.departure)
      : a.departure.localeCompare(b.departure),
  )
  return rows.filter((r) => r.quotes.length)
}

/** One route by id, public access only; cached per request. */
export const getBusRoute = cache(async (id: number, locale: Locale): Promise<PublicBusRoute | null> => {
  const payload = await getPayloadClient()
  return (await publicBusRoutes(payload, { ids: [id], locale }))[0] ?? null
})
