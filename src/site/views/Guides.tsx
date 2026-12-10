import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { RichText } from '@payloadcms/richtext-lexical/react'
import type { JSXConvertersFunction } from '@payloadcms/richtext-lexical/react'
import { dayLabel, guidePath, href, stopPath, t, type Locale } from '../i18n'
import { gt } from '../guideText'
import { getLoopAreas, listHomestays } from '../data'
import { getGuide, guideCover, headingsOf, listGuides, nodeText, plainText, type GuideCard } from '../guides'
import { absolute, demoRobots, firstParam, pageOpenGraph, pairAlternates } from '../meta'
import { Placeholder, StayRow } from './HomestayList'
import { JsonLd, breadcrumbLd } from '../components/JsonLd'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { cn } from '../utils'

type SP = Record<string, string | string[] | undefined>
const CATEGORIES = ['guide', 'attraction', 'itinerary', 'food'] as const

const vnDay = (iso?: string | null) => (iso ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(iso)) : undefined)

export const guideListMetadata = (locale: Locale): Metadata => {
  const g = gt(locale)
  const url = guidePath(locale)
  return {
    title: g.guidesTitle,
    description: g.guidesLede,
    alternates: pairAlternates(locale, guidePath('vi'), guidePath('en')),
    openGraph: pageOpenGraph(locale, { title: g.guidesTitle, description: g.guidesLede, url }),
  }
}

export async function GuideListPage({ locale, searchParams }: { locale: Locale; searchParams: SP }) {
  const g = gt(locale)
  const wanted = firstParam(searchParams.category)
  const category = CATEGORIES.find((c) => c === wanted)
  const [guides, areas] = await Promise.all([listGuides(locale, { category }), getLoopAreas(locale)])
  const areaName = (code?: string | null) => areas.find((a) => a.code === code)?.name
  const chip =
    'inline-flex whitespace-nowrap rounded-full border px-4 py-1.5 font-medium text-foreground no-underline hover:bg-card aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground'

  return (
    <>
      <section className="karst-edge bg-primary text-primary-foreground">
        <div className="wrap pt-10 pb-16">
          <h1 className="text-4xl leading-[1.1] font-extrabold tracking-tight text-balance sm:text-5xl">{g.guidesTitle}</h1>
          <p className="mt-3 max-w-[60ch] text-lg opacity-90">{g.guidesLede}</p>
        </div>
      </section>
      <section className="wrap pt-6 pb-16" aria-labelledby="guides-title">
        <h2 id="guides-title" className="sr-only">
          {category ? g.category[category] : g.guides}
        </h2>
        <nav aria-label={g.guides} className="mb-6">
          <ul className="flex gap-2 overflow-x-auto pb-2">
            <li>
              <Link href={guidePath(locale)} aria-current={!category ? 'page' : undefined} className={chip}>
                {g.allCategories}
              </Link>
            </li>
            {CATEGORIES.map((c) => (
              <li key={c}>
                <Link href={`${guidePath(locale)}?category=${c}`} aria-current={category === c ? 'page' : undefined} className={chip}>
                  {g.category[c]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {guides.length === 0 ? (
          <Card>
            <CardContent>
              <p>{g.noGuides}</p>
            </CardContent>
          </Card>
        ) : (
          <GuideGrid guides={guides} locale={locale} areaName={areaName} />
        )}
      </section>
    </>
  )
}

export function GuideGrid({ guides, locale, areaName }: { guides: GuideCard[]; locale: Locale; areaName: (code?: string | null) => string | undefined }) {
  const g = gt(locale)
  return (
    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {guides.map((p) => (
        <li key={p.id} className="group relative grid content-start gap-2">
          <div className="relative aspect-[3/2] overflow-hidden rounded-md bg-indigo-tint">
            {p.cover?.url ? (
              <Image src={p.cover.url} alt="" fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="object-cover" />
            ) : (
              <Placeholder label={areaName(p.area)} />
            )}
          </div>
          <p className="text-sm font-bold text-moss">
            {g.category[p.category]}
            {areaName(p.area) ? ` · ${areaName(p.area)}` : ''}
          </p>
          <h3 className="text-xl leading-snug font-bold">
            <Link href={guidePath(locale, p.slug)} className="text-foreground no-underline after:absolute after:inset-0 group-hover:underline">
              {p.title}
            </Link>
          </h3>
          {p.excerpt && <p className="line-clamp-3 text-muted-foreground">{p.excerpt}</p>}
          {p.isDemo && (
            <p>
              <Badge variant="accent">{t(locale).demo}</Badge>
            </p>
          )}
        </li>
      ))}
    </ul>
  )
}

export const guideDetailMetadata = async (locale: Locale, slug: string): Promise<Metadata> => {
  const post = await getGuide(slug, locale)
  if (!post) return { title: gt(locale).guideNotFound, robots: { index: false } }
  const title = post.seo?.metaTitle || post.title
  const description = post.seo?.metaDescription || post.excerpt || plainText(post.content)
  const cover = guideCover(post)
  return {
    title,
    description,
    alternates: pairAlternates(locale, guidePath('vi', post.slug), guidePath('en', post.slug)),
    openGraph: pageOpenGraph(locale, { title, description, url: guidePath(locale, post.slug), image: cover, type: 'article', modifiedTime: post.updatedAt }),
    robots: demoRobots(post.isDemo),
  }
}

/** Headings get the ids the table of contents links to; everything else uses the default converters. */
const withHeadingIds =
  (ids: string[]): JSXConvertersFunction =>
  ({ defaultConverters }) => {
    let i = 0
    return {
      ...defaultConverters,
      heading: ({ node, nodesToJSX }) => {
        const Tag = (['h2', 'h3', 'h4'].includes(node.tag) ? node.tag : 'h2') as 'h2' | 'h3' | 'h4'
        const text = nodeText(node as never).trim()
        const id = Tag !== 'h4' && text ? ids[i++] : undefined
        return (
          <Tag id={id} className="scroll-mt-6">
            {nodesToJSX({ nodes: node.children })}
          </Tag>
        )
      },
    }
  }

export async function GuideDetailPage({ locale, slug }: { locale: Locale; slug: string }) {
  const g = gt(locale)
  const post = await getGuide(slug, locale)
  if (!post) notFound()
  const areas = await getLoopAreas(locale)
  const area = areas.find((a) => a.code === post.area)
  const [stays, related] = await Promise.all([
    area ? listHomestays(locale, area.code) : Promise.resolve([]),
    area ? listGuides(locale, { area: area.code, limit: 4 }) : listGuides(locale, { category: post.category, limit: 4 }),
  ])
  const others = related.filter((r) => r.id !== post.id).slice(0, 3)
  const headings = headingsOf(post.content)
  const cover = guideCover(post)
  const updated = vnDay(post.updatedAt)
  const description = post.excerpt || plainText(post.content)

  return (
    <article className="pt-6 pb-16">
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: post.title,
          description,
          inLanguage: locale,
          dateModified: post.updatedAt,
          datePublished: post.createdAt,
          image: cover?.url ? [absolute(cover.url)] : undefined,
          mainEntityOfPage: absolute(guidePath(locale, post.slug)),
          publisher: { '@type': 'Organization', name: t(locale).siteName, url: absolute(href(locale)) },
        }}
      />
      <JsonLd
        data={breadcrumbLd([
          { name: g.home, url: absolute(href(locale)) },
          { name: g.guides, url: absolute(guidePath(locale)) },
          { name: post.title, url: absolute(guidePath(locale, post.slug)) },
        ])}
      />
      <div className="wrap">
        <nav aria-label="Breadcrumb" className="mb-5 text-sm">
          <ol className="flex flex-wrap gap-x-2 text-muted-foreground [&>li+li]:before:mr-2 [&>li+li]:before:content-['›']">
            <li>
              <Link href={href(locale)}>{g.home}</Link>
            </li>
            <li>
              <Link href={guidePath(locale)}>{g.guides}</Link>
            </li>
            <li aria-current="page" className="text-foreground">
              {post.title}
            </li>
          </ol>
        </nav>
        <header className="mb-6 grid max-w-[46rem] justify-items-start gap-2">
          <p className="text-sm font-bold text-moss">
            {g.category[post.category]}
            {area ? ' · ' : ''}
            {area && <Link href={stopPath(locale, area.code)}>{area.name}</Link>}
          </p>
          <h1 className="text-4xl leading-[1.1] font-extrabold tracking-tight text-balance sm:text-5xl">{post.title}</h1>
          {post.excerpt && <p className="text-xl text-muted-foreground">{post.excerpt}</p>}
          <p className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            {updated && <time dateTime={updated}>{g.updated(dayLabel(updated, locale))}</time>}
            {post.isDemo && <Badge variant="accent">{t(locale).demo}</Badge>}
          </p>
        </header>
      </div>

      {cover?.url && (
        <div className="wrap mb-8">
          <div className="relative aspect-[2/1] max-h-[460px] w-full overflow-hidden rounded-md bg-indigo-tint">
            <Image src={cover.url} alt={cover.alt} fill priority sizes="(max-width: 1200px) 100vw, 1200px" className="object-cover" />
          </div>
        </div>
      )}

      <div className={cn('wrap grid items-start gap-10', headings.length > 1 && 'min-[960px]:grid-cols-[minmax(0,46rem)_16rem] min-[960px]:justify-between')}>
        {headings.length > 1 && (
          <nav aria-labelledby="toc-title" className="rounded-md border bg-card p-4 min-[960px]:sticky min-[960px]:top-6 min-[960px]:order-2">
            <h2 id="toc-title" className="mb-2 font-bold">
              {g.toc}
            </h2>
            <ol className="grid gap-1.5 text-sm">
              {headings.map((h) => (
                <li key={h.id} className={h.level === 3 ? 'pl-4' : undefined}>
                  <a href={`#${h.id}`}>{h.text}</a>
                </li>
              ))}
            </ol>
          </nav>
        )}
        <div className="prose-guide min-w-0 max-w-[46rem] text-lg [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-highlight [&_blockquote]:pl-4 [&_blockquote]:italic [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-2xl [&_h2]:font-extrabold [&_h2]:tracking-tight [&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:text-xl [&_h3]:font-bold [&_li]:mt-1 [&_ol]:list-decimal [&_ol]:pl-6 [&_p+p]:mt-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ul+p]:mt-4 [&_p+ul]:mt-3 [&_img]:rounded-md">
          {post.content ? (
            <RichText data={post.content as Parameters<typeof RichText>[0]['data']} converters={withHeadingIds(headings.map((h) => h.id))} disableIndent />
          ) : null}
        </div>
      </div>

      {area && (
        <section className="wrap mt-14" aria-labelledby="stays-title">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="stays-title" className="text-2xl font-extrabold tracking-tight">
                {g.staysAt(area.name)}
              </h2>
              <p className="text-muted-foreground">{g.staysAtLede}</p>
            </div>
            <Button asChild variant="outline">
              <Link href={stopPath(locale, area.code)}>{g.seeStop(area.name)}</Link>
            </Button>
          </div>
          {stays.length ? (
            <ul className="grid gap-px overflow-hidden rounded-xl bg-border">
              {stays.slice(0, 4).map((h) => (
                <StayRow key={h.id} h={h} locale={locale} areaName={area.name} />
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">{g.noStaysAt}</p>
          )}
        </section>
      )}

      {others.length > 0 && (
        <section className="wrap mt-14" aria-labelledby="more-title">
          <h2 id="more-title" className="mb-5 text-2xl font-extrabold tracking-tight">
            {area ? g.guidesAt(area.name) : g.allGuides}
          </h2>
          <GuideGrid guides={others} locale={locale} areaName={(c) => areas.find((a) => a.code === c)?.name} />
          <p className="mt-6">
            <Link href={guidePath(locale)} className="font-medium">
              {g.allGuides}
            </Link>
          </p>
        </section>
      )}
    </article>
  )
}

