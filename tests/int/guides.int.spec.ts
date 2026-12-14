// @vitest-environment node
/**
 * Day 6: guides, stops, sitemap, robots, structured data.
 * Runs against the local D1 database (migrated, .wrangler/state). Creates its own fixtures and removes them.
 */
import { getPayload, type Payload } from 'payload'
import config from '@/payload.config'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { getGuide, headingsOf, listGuides, plainText, safeHref } from '@/site/guides'
import { demoRobots, pageMeta } from '@/site/meta'
import { guidePath, stopPath, switchPath } from '@/site/i18n'
import { ldJson } from '@/site/components/JsonLd'
import sitemap from '@/app/sitemap'
import robots from '@/app/robots'

const TAG = `g6-${Date.now()}`
let payload: Payload
const lex = (...children: Record<string, unknown>[]) => ({ root: { type: 'root', children, direction: 'ltr', format: '', indent: 0, version: 1 } })
const node = (type: string, text: string, extra: Record<string, unknown> = {}) => ({
  type,
  ...extra,
  children: [{ type: 'text', text, format: 0, detail: 0, mode: 'normal', style: '', version: 1 }],
  direction: 'ltr',
  format: '',
  indent: 0,
  version: 1,
})
const post = (slug: string, extra: Record<string, unknown> = {}) =>
  payload.create({
    collection: 'posts',
    data: { title: `${TAG} ${slug}`, slug: `${TAG}-${slug}`, category: 'guide', area: 'dong-van', content: lex(node('paragraph', 'Nội dung')) as never, _status: 'published', ...extra },
  })

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  const dest = await payload.create({ collection: 'destinations', data: { name: `${TAG} dest`, slug: `${TAG}-dest` } })
  const base = { type: 'homestay' as const, destination: dest.id, area: 'dong-van', depositPercent: 50, commissionPercent: 10 }
  await payload.create({ collection: 'providers', data: { ...base, name: `${TAG} real`, slug: `${TAG}-real` } })
  await payload.create({ collection: 'providers', data: { ...base, name: `${TAG} off`, slug: `${TAG}-off`, active: false } })
  await payload.create({ collection: 'providers', data: { ...base, name: `${TAG} demo`, slug: `${TAG}-demo`, isDemo: true } })
  await post('live')
  await post('draft', { _status: 'draft' })
  await post('demo', { isDemo: true })
}, 120_000)

afterAll(async () => {
  if (!payload) return
  await payload.delete({ collection: 'posts', where: { slug: { like: TAG } } })
  await payload.delete({ collection: 'providers', where: { slug: { like: TAG } } })
  await payload.delete({ collection: 'destinations', where: { slug: { like: TAG } } })
}, 120_000)

const env = { ...process.env }
afterEach(() => {
  for (const k of ['VERCEL_ENV', 'APP_ENV', 'SITE_NOINDEX'] as const) {
    if (env[k] === undefined) delete process.env[k]
    else process.env[k] = env[k]
  }
})

describe('guides (issue #38)', () => {
  it('lists and opens only published guides', async () => {
    const slugs = (await listGuides('vi', { area: 'dong-van', limit: 200 })).map((g) => g.slug)
    expect(slugs).toContain(`${TAG}-live`)
    expect(slugs).not.toContain(`${TAG}-draft`)
    expect(await getGuide(`${TAG}-draft`, 'vi')).toBeNull()
    expect((await getGuide(`${TAG}-live`, 'en'))?.title).toBe(`${TAG} live`) // falls back to Vietnamese
  })

  it('builds unique heading ids for the table of contents and a plain-text description', () => {
    const doc = lex(
      node('heading', 'Ngày 1: Đồng Văn', { tag: 'h2' }),
      node('paragraph', 'Đi sớm.'),
      node('heading', 'Ngày 1: Đồng Văn', { tag: 'h2' }),
      node('heading', 'Ăn gì', { tag: 'h3' }),
      node('heading', 'Bỏ qua', { tag: 'h4' }),
      node('heading', '   ', { tag: 'h2' }),
    )
    expect(headingsOf(doc)).toEqual([
      { id: 'ngay-1-dong-van', text: 'Ngày 1: Đồng Văn', level: 2 },
      { id: 'ngay-1-dong-van-2', text: 'Ngày 1: Đồng Văn', level: 2 },
      { id: 'an-gi', text: 'Ăn gì', level: 3 },
    ])
    expect(headingsOf(null)).toEqual([])
    // Suffixes never clash with a real heading, and layout ids are never reused.
    const tricky = lex(node('heading', 'Đồng Văn', { tag: 'h2' }), node('heading', 'Đồng Văn 2', { tag: 'h2' }), node('heading', 'Đồng Văn', { tag: 'h2' }), node('heading', 'Main', { tag: 'h2' }), node('heading', 'Tổng quan', { tag: 'h1' }))
    const ids = headingsOf(tricky).map((h) => h.id)
    expect(ids).toEqual(['dong-van', 'dong-van-2', 'dong-van-3', 'main-2'])
    expect(plainText(lex(node('paragraph', 'a '.repeat(200))), 20).length).toBeLessThanOrEqual(20)
  })

  it('paths translate between languages', () => {
    expect(guidePath('vi', 'x')).toBe('/cam-nang/x')
    expect(guidePath('en', 'x')).toBe('/en/guides/x')
    expect(stopPath('en', 'dong-van')).toBe('/en/stops/dong-van')
    expect(switchPath('/cam-nang/x', 'en')).toBe('/en/guides/x')
    expect(switchPath('/en/stops/meo-vac', 'vi')).toBe('/chang/meo-vac')
  })
})

describe('guide rendering', () => {
  it('renders TOC ids on the listed headings only (h1/h4/h5 get none) and neutralises unsafe links', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server')
    const { RichText } = await import('@payloadcms/richtext-lexical/react')
    const content = lex(
      node('heading', 'Tổng quan', { tag: 'h1' }),
      node('heading', 'Đi lại', { tag: 'h2' }),
      node('heading', 'Chi tiết', { tag: 'h5' }),
      node('heading', 'Ăn uống', { tag: 'h3' }),
      {
        type: 'paragraph',
        children: [
          { type: 'link', fields: { url: 'javascript:alert(1)', linkType: 'custom', newTab: false }, children: [{ type: 'text', text: 'x', format: 0, version: 1 }], version: 3 },
          { type: 'link', fields: { url: 'https://example.com/a', linkType: 'custom', newTab: true }, children: [{ type: 'text', text: 'y', format: 0, version: 1 }], version: 3 },
        ],
        version: 1,
      },
    )
    const { guideConverters } = await import('@/site/components/guideRichText')
    const html = renderToStaticMarkup(RichText({ data: content as never, converters: guideConverters(headingsOf(content).map((h) => h.id)) }) as never)
    expect(html).toMatch(/<h2 class="scroll-mt-6">Tổng quan<\/h2>/)
    expect(html).toContain('<h2 id="di-lai"')
    expect(html).toContain('<h3 id="an-uong"')
    expect(html).toMatch(/<h5 class="scroll-mt-6">Chi tiết/)
    expect(html).not.toContain('javascript:')
    expect(html).toContain('href="https://example.com/a"')
  })

  it('only lets safe link schemes through', () => {
    expect(safeHref('javascript:alert(1)')).toBe('#')
    expect(safeHref(' JaVaScRiPt:x')).toBe('#')
    expect(safeHref('data:text/html,x')).toBe('#')
    expect(safeHref('https://a.vn')).toBe('https://a.vn')
    expect(safeHref('/cam-nang')).toBe('/cam-nang')
    expect(safeHref('mailto:a@b.vn')).toBe('mailto:a@b.vn')
    expect(safeHref(null)).toBe('#')
  })
})

describe('metadata (issue #40)', () => {
  it('page metadata never carries undefined keys that would wipe the layout (preview noindex)', () => {
    expect(pageMeta({ title: 'a', description: undefined, robots: undefined })).toEqual({ title: 'a' })
    process.env.VERCEL_ENV = 'preview'
    expect(demoRobots(false)).toEqual({ index: false, follow: false })
    process.env.VERCEL_ENV = 'production'
    expect(demoRobots(false)).toBeUndefined()
    expect(demoRobots(true)).toEqual({ index: false, follow: true })
  })
})

describe('sitemap and robots (issue #41)', () => {
  it('lists active real homestays and published real guides in both languages, nothing else', async () => {
    delete process.env.SITE_NOINDEX
    const urls = (await sitemap()).map((e) => e.url)
    const has = (p: string) => urls.some((u) => u.endsWith(p))
    expect(has(`/homestay/${TAG}-real`)).toBe(true)
    expect(has(`/en/homestay/${TAG}-real`)).toBe(true)
    expect(has(`/cam-nang/${TAG}-live`)).toBe(true)
    expect(has(`/en/guides/${TAG}-live`)).toBe(true)
    for (const hidden of [`${TAG}-off`, `${TAG}-demo`, `${TAG}-draft`]) expect(urls.some((u) => u.includes(hidden)), hidden).toBe(false)
    expect(urls.some((u) => /\/admin|\/api\/|gio-hang|tra-cuu|\/cart|\/lookup/.test(u))).toBe(false)
    const entry = (await sitemap()).find((e) => e.url.endsWith(`/cam-nang/${TAG}-live`))
    expect(Object.keys(entry?.alternates?.languages ?? {})).toEqual(['vi', 'en', 'x-default'])
  })

  it('previews are not indexed', async () => {
    delete process.env.SITE_NOINDEX
    process.env.VERCEL_ENV = 'preview'
    expect(await sitemap()).toEqual([])
    expect(robots().rules).toEqual({ userAgent: '*', disallow: '/' })
    // Cloudflare staging: APP_ENV wins over VERCEL_ENV.
    process.env.VERCEL_ENV = 'production'
    process.env.APP_ENV = 'staging'
    expect(await sitemap()).toEqual([])
    expect(robots().rules).toEqual({ userAgent: '*', disallow: '/' })
    delete process.env.APP_ENV
    process.env.SITE_NOINDEX = 'true'
    expect(robots().rules).toEqual({ userAgent: '*', disallow: '/' })
    expect(await sitemap()).toEqual([])
    expect(demoRobots(false)).toEqual({ index: false, follow: false })
    expect((await import('@/site/meta')).siteMetadata('vi').robots).toEqual({ index: false, follow: false })
    delete process.env.SITE_NOINDEX
    const r = robots()
    expect(r.sitemap).toMatch(/\/sitemap\.xml$/)
    expect(JSON.stringify(r.rules)).toContain('/admin')
  })
})

describe('structured data (issue #40)', () => {
  it('JSON-LD cannot close its script tag', () => {
    const out = ldJson({ name: '</script><script>alert(1)</script>' })
    expect(out).not.toContain('<')
    expect(JSON.parse(out).name).toBe('</script><script>alert(1)</script>')
  })
})
