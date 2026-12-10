import { cache } from 'react'
import type { Where } from 'payload'
import type { Destination, Media, Provider, RoomType } from '@/payload-types'
import { getPayloadClient } from '@/lib/payload'
import type { Locale } from './i18n'

/*
 * Every read here runs with public access (overrideAccess: false, no user), so the site shows
 * exactly what an anonymous visitor may see, even when a staff member is logged in.
 */

export type Area = { code: string; name: string }

export const getLoopAreas = async (locale: Locale): Promise<Area[]> => {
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
  return (d?.areas ?? []).map((a) => ({ code: a.code, name: a.name }))
}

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
