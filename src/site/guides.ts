import { cache } from 'react'
import type { Where } from 'payload'
import type { Media, Post } from '@/payload-types'
import { slugify } from '@/fields/slug'
import { getPayloadClient } from '@/lib/payload'
import type { Locale } from './i18n'

/*
 * Guide reads run with public access (overrideAccess: false, no user): only published posts,
 * even when a staff member is logged in and browsing the site.
 */

export type GuideCard = Pick<Post, 'id' | 'title' | 'slug' | 'excerpt' | 'category' | 'area' | 'isDemo' | 'updatedAt'> & { cover?: Media }

const media = (m: unknown): Media | undefined => (m && typeof m === 'object' && (m as Media).url ? (m as Media) : undefined)

export const listGuides = async (locale: Locale, opts: { area?: string; category?: string; limit?: number } = {}): Promise<GuideCard[]> => {
  const payload = await getPayloadClient()
  const and: Where[] = [{ _status: { equals: 'published' } }]
  if (opts.area) and.push({ area: { equals: opts.area } })
  if (opts.category) and.push({ category: { equals: opts.category } })
  const res = await payload.find({
    collection: 'posts',
    where: { and },
    sort: '-updatedAt',
    limit: opts.limit ?? 50,
    depth: 1,
    locale,
    draft: false,
    overrideAccess: false,
    select: { title: true, slug: true, excerpt: true, category: true, area: true, isDemo: true, cover: true, updatedAt: true },
  })
  return res.docs.map((p) => ({ ...p, cover: media(p.cover) }))
}

/** One published guide by slug; cached per request so metadata and page share the read. */
export const getGuide = cache(async (slug: string, locale: Locale): Promise<Post | null> => {
  const payload = await getPayloadClient()
  const res = await payload.find({
    collection: 'posts',
    where: { and: [{ slug: { equals: slug } }, { _status: { equals: 'published' } }] },
    limit: 1,
    depth: 1,
    locale,
    draft: false,
    overrideAccess: false,
  })
  return res.docs[0] ?? null
})

export const guideCover = (p: Pick<Post, 'cover'>): Media | undefined => media(p.cover)

type LexNode = { type?: string; tag?: string; text?: string; children?: LexNode[] }

export const nodeText = (n: LexNode): string => (n.text ?? '') + (n.children ?? []).map(nodeText).join('')

export type Heading = { id: string; text: string; level: 2 | 3 }

/**
 * h2/h3 headings of a Lexical document with stable, unique ids, in document order.
 * The page renders headings with the same ids (headingIds), so the table of contents links work.
 */
export const headingsOf = (content: unknown): Heading[] => {
  const root = (content as { root?: LexNode } | null)?.root
  const out: Heading[] = []
  // Ids already used by the page layout, so a heading called "Main" cannot clash with <main id="main">.
  const used = new Set(RESERVED_IDS)
  for (const n of root?.children ?? []) {
    if (!tocHeading(n)) continue
    const text = nodeText(n).trim()
    const base = slugify(text) || 'muc'
    let id = base
    for (let k = 2; used.has(id); k++) id = `${base}-${k}`
    used.add(id)
    out.push({ id, text, level: n.tag === 'h2' ? 2 : 3 })
  }
  return out
}

const RESERVED_IDS = ['main', 'toc-title', 'stays-title', 'more-title', 'guides-title']

/** The headings listed in the table of contents: h2 and h3 with text. The renderer uses the same test. */
export const tocHeading = (n: LexNode): boolean => n.type === 'heading' && (n.tag === 'h2' || n.tag === 'h3') && nodeText(n).trim() !== ''

/** Only web, mail and phone links (and in-page or relative ones) from the CMS; anything else becomes "#". */
export const safeHref = (url: unknown): string => {
  if (typeof url !== 'string') return '#'
  const u = url.trim()
  if (/^(https?:|mailto:|tel:)/i.test(u) || /^[/#?]/.test(u)) return u
  return /^[a-z][a-z0-9+.-]*:/i.test(u) ? '#' : u
}

/** Plain-text excerpt from the document, for descriptions when the post has no excerpt. */
export const plainText = (content: unknown, max = 160): string => {
  const root = (content as { root?: LexNode } | null)?.root
  const text = (root?.children ?? [])
    .filter((n) => n.type === 'paragraph')
    .map(nodeText)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > max ? `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : text
}
