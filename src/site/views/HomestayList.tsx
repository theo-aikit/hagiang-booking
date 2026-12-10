import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { formatVND, href, stopPath, t, type Locale } from '../i18n'
import { getLoopAreas, listHomestays, type Area, type HomestayCard } from '../data'
import { alternates, firstParam, pageOpenGraph } from '../meta'
import { gt } from '../guideText'
import { KarstMark } from '../components/RootDocument'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { cn } from '../utils'

type SP = Record<string, string | string[] | undefined>

export const homestayListMetadata = (locale: Locale): Metadata => ({
  // The home page: the full site name reads better in search results than "Homestay · …".
  title: { absolute: `${t(locale).siteName}: ${locale === 'vi' ? 'homestay và xe khách vòng cung Hà Giang' : 'Ha Giang Loop homestays and buses'}` },
  description: gt(locale).homeDescription,
  alternates: alternates(locale, '/'),
  openGraph: pageOpenGraph(locale, { title: t(locale).siteName, description: gt(locale).homeDescription, url: href(locale) }),
})

export async function HomestayListPage({ locale, searchParams }: { locale: Locale; searchParams: SP }) {
  const d = t(locale)
  const areas = await getLoopAreas(locale)
  const wanted = firstParam(searchParams.area)
  const area = areas.find((a) => a.code === wanted)?.code
  const homestays = await listHomestays(locale, area)
  const areaName = (code?: string | null) => areas.find((a) => a.code === code)?.name

  return (
    <>
      <section className="karst-edge bg-primary text-primary-foreground">
        <div className="wrap pt-10 pb-16">
          <h1 className="max-w-[18ch] text-4xl leading-[1.1] font-extrabold tracking-tight text-balance sm:text-5xl lg:text-6xl">{d.tagline}</h1>
        </div>
      </section>
      <LoopStrip locale={locale} areas={areas} current={area} />

      <section className="wrap pt-8 pb-16" aria-labelledby="listing-title">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="listing-title" className="text-2xl font-extrabold tracking-tight">
            {area ? `${d.homestays}: ${areaName(area)}` : d.homestays}
          </h2>
          {area && (
            <Link href={stopPath(locale, area)} className="font-medium">
              {gt(locale).seeStop(areaName(area) ?? '')}
            </Link>
          )}
        </div>
        {homestays.length === 0 ? (
          <Card>
            <CardContent className="grid justify-items-start gap-4">
              <p>{d.noHomestays}</p>
              <Button asChild>
                <Link href={href(locale)}>{d.seeAll}</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <ul className="grid gap-px overflow-hidden rounded-xl bg-border">
            {homestays.map((h) => (
              <StayRow key={h.id} h={h} locale={locale} areaName={areaName(h.area)} />
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

/** The loop as a route line; each stop filters the list. */
function LoopStrip({ locale, areas, current }: { locale: Locale; areas: Area[]; current?: string }) {
  const d = t(locale)
  if (!areas.length) return null
  const stop =
    'inline-flex items-center gap-2 whitespace-nowrap rounded-full py-2 pr-4 pl-2.5 font-medium text-foreground no-underline hover:bg-card aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground'
  return (
    <nav className="pt-5" aria-label={d.loopTitle}>
      <div className="wrap">
        <p className="mb-3 font-bold">{d.loopTitle}</p>
        <ol className="flex overflow-x-auto pb-3 [scrollbar-width:thin]">
          <li className="shrink-0">
            <Link href={href(locale)} aria-current={!current ? 'page' : undefined} className={cn(stop, 'mr-4 border pl-4')}>
              {d.allAreas}
            </Link>
          </li>
          {areas.map((a) => (
            <li key={a.code} className="relative shrink-0 before:absolute before:top-[1.15rem] before:-left-3 before:w-3 before:border-t-2 before:border-dashed before:border-stone-2">
              <Link
                href={`${href(locale)}?area=${encodeURIComponent(a.code)}`}
                aria-current={current === a.code ? 'page' : undefined}
                className={cn(stop, 'group mr-4')}
              >
                <span
                  className="size-3 rounded-full border-2 border-primary bg-background group-aria-[current=page]:border-white group-aria-[current=page]:bg-highlight"
                  aria-hidden="true"
                />
                {a.name}
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  )
}

export function StayRow({ h, locale, areaName }: { h: HomestayCard; locale: Locale; areaName?: string }) {
  const d = t(locale)
  const link = href(locale, `/homestay/${h.slug}`)
  return (
    <li className="grid items-center gap-3 bg-card p-4 sm:grid-cols-[240px_1fr_auto] sm:gap-6">
      <Link href={link} className="relative block aspect-[4/3] overflow-hidden rounded-md bg-indigo-tint" tabIndex={-1} aria-hidden="true">
        {h.image?.url ? (
          <Image src={h.image.url} alt="" fill sizes="(max-width: 640px) 100vw, 240px" className="object-cover" />
        ) : (
          <Placeholder label={areaName} />
        )}
      </Link>
      <div>
        {areaName && <p className="mb-0.5 text-sm font-bold text-moss">{areaName}</p>}
        <h3 className="text-xl font-bold leading-snug">
          <Link href={link} className="text-foreground no-underline hover:underline">
            {h.name}
          </Link>
        </h3>
        {h.shortDescription && <p className="mt-1.5 max-w-[60ch] text-muted-foreground">{h.shortDescription}</p>}
        <p className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
          {h.maxCapacity > 0 && <span>{d.guests(h.maxCapacity)}</span>}
          {h.isDemo && <Badge variant="accent">{d.demo}</Badge>}
        </p>
      </div>
      {h.fromPrice !== undefined && <FromPrice amount={h.fromPrice} locale={locale} className="sm:pr-2 sm:text-right" />}
    </li>
  )
}

export function FromPrice({ amount, locale, className }: { amount: number; locale: Locale; className?: string }) {
  const d = t(locale)
  return (
    <p className={cn('whitespace-nowrap text-sm text-muted-foreground', className)}>
      {d.from} <strong className="text-lg font-extrabold text-primary">{formatVND(amount, locale)}</strong>
      {d.perNight}
    </p>
  )
}

export function Placeholder({ label }: { label?: string }) {
  return (
    <div className="absolute inset-0 grid place-content-center justify-items-center gap-1.5 bg-gradient-to-b from-indigo-tint to-stone text-sm font-bold text-primary">
      <KarstMark className="h-12 w-24 fill-primary opacity-85" />
      {label && <span>{label}</span>}
    </div>
  )
}
