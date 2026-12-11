import type { MetadataRoute } from 'next'
import { getPayloadClient } from '@/lib/payload'
import { publicBusRoutes } from '@/lib/busAvailability'
import { busPath, guidePath, href, privacyPath, stopPath } from '@/site/i18n'
import { getLoopAreas } from '@/site/data'
import { absolute, indexable } from '@/site/meta'

export const dynamic = 'force-dynamic'

type Entry = MetadataRoute.Sitemap[number]

/** One entry per language, each listing both versions as alternates (hreflang). */
const pair = (vi: string, en: string, extra: Omit<Entry, 'url'> = {}): Entry[] => {
  const languages = { vi: absolute(vi), en: absolute(en), 'x-default': absolute(vi) }
  return [
    { url: absolute(vi), alternates: { languages }, ...extra },
    { url: absolute(en), alternates: { languages }, ...extra },
  ]
}

/**
 * Public pages only, read with public access: active homestays and bus routes of active partners,
 * published guides, the stops on the loop. Demo data ("[Mẫu]") is left out. Previews list nothing.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!indexable()) return []
  const payload = await getPayloadClient()
  const [homestays, routes, posts, areas] = await Promise.all([
    payload.find({
      collection: 'providers',
      where: { and: [{ type: { equals: 'homestay' } }, { isDemo: { not_equals: true } }] },
      pagination: false,
      depth: 0,
      overrideAccess: false,
      select: { slug: true, updatedAt: true },
    }),
    publicBusRoutes(payload),
    payload.find({
      collection: 'posts',
      where: { and: [{ _status: { equals: 'published' } }, { isDemo: { not_equals: true } }] },
      pagination: false,
      depth: 0,
      draft: false,
      overrideAccess: false,
      select: { slug: true, updatedAt: true },
    }),
    getLoopAreas('vi'),
  ])
  return [
    ...pair(href('vi'), href('en'), { changeFrequency: 'daily', priority: 1 }),
    ...pair(busPath('vi'), busPath('en'), { changeFrequency: 'daily', priority: 0.8 }),
    ...pair(guidePath('vi'), guidePath('en'), { changeFrequency: 'weekly', priority: 0.7 }),
    ...pair(privacyPath('vi'), privacyPath('en'), { changeFrequency: 'yearly', priority: 0.2 }),
    ...areas.flatMap((a) => pair(stopPath('vi', a.code), stopPath('en', a.code), { changeFrequency: 'weekly', priority: 0.7 })),
    ...homestays.docs.flatMap((p) =>
      pair(href('vi', `/homestay/${p.slug}`), href('en', `/homestay/${p.slug}`), { lastModified: p.updatedAt, changeFrequency: 'weekly', priority: 0.9 }),
    ),
    ...routes
      .filter((r) => !r.operator.isDemo)
      .flatMap((r) => pair(busPath('vi', r.id), busPath('en', r.id), { changeFrequency: 'weekly', priority: 0.6 })),
    ...posts.docs.flatMap((p) => pair(guidePath('vi', p.slug), guidePath('en', p.slug), { lastModified: p.updatedAt, changeFrequency: 'monthly', priority: 0.6 })),
  ]
}
