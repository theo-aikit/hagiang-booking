import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { href, stopPath, t, type Locale } from '../i18n'
import { gt } from '../guideText'
import { getLoopAreas, listHomestays } from '../data'
import { listGuides } from '../guides'
import { absolute, pageOpenGraph, pairAlternates } from '../meta'
import { StayRow } from './HomestayList'
import { GuideGrid } from './Guides'
import { JsonLd, breadcrumbLd } from '../components/JsonLd'
import { Card, CardContent } from '../components/ui/card'
import { cn } from '../utils'

const getStop = async (locale: Locale, code: string) => {
  const areas = await getLoopAreas(locale)
  const i = areas.findIndex((a) => a.code === code)
  return i < 0 ? null : { area: areas[i], index: i, areas }
}

export const stopMetadata = async (locale: Locale, code: string): Promise<Metadata> => {
  const s = await getStop(locale, code)
  if (!s) return { title: gt(locale).stopNotFound, robots: { index: false } }
  const title = locale === 'vi' ? `${s.area.name}, Hà Giang` : `${s.area.name}, Ha Giang`
  const description = s.area.summary || gt(locale).stopLede(s.area.name)
  return {
    title,
    description,
    alternates: pairAlternates(locale, stopPath('vi', code), stopPath('en', code)),
    openGraph: pageOpenGraph(locale, { title, description, url: stopPath(locale, code) }),
  }
}

export async function StopPage({ locale, code }: { locale: Locale; code: string }) {
  const g = gt(locale)
  const d = t(locale)
  const s = await getStop(locale, code)
  if (!s) notFound()
  const { area, areas, index } = s
  const [stays, guides] = await Promise.all([listHomestays(locale, area.code), listGuides(locale, { area: area.code, limit: 6 })])
  const areaName = (c?: string | null) => areas.find((a) => a.code === c)?.name

  return (
    <>
      <JsonLd
        data={breadcrumbLd([
          { name: g.home, url: absolute(href(locale)) },
          { name: area.name, url: absolute(stopPath(locale, area.code)) },
        ])}
      />
      <section className="karst-edge bg-primary text-primary-foreground">
        <div className="wrap pt-8 pb-16">
          <nav aria-label="Breadcrumb" className="mb-4 text-sm">
            <Link href={href(locale)} className="text-primary-foreground/85 before:content-['‹_']">
              {g.home}
            </Link>
          </nav>
          <p className="font-bold opacity-85">
            {locale === 'vi' ? `Chặng ${index + 1}/${areas.length} trên vòng cung` : `Stop ${index + 1} of ${areas.length} on the loop`}
          </p>
          <h1 className="text-4xl leading-[1.1] font-extrabold tracking-tight sm:text-5xl lg:text-6xl">{area.name}</h1>
          <p className="mt-3 max-w-[60ch] text-lg opacity-90">{area.summary || g.stopLede(area.name)}</p>
        </div>
      </section>

      <section className="wrap pt-8" aria-labelledby="stays-title">
        <h2 id="stays-title" className="mb-5 text-2xl font-extrabold tracking-tight">
          {g.staysAt(area.name)}
        </h2>
        {stays.length ? (
          <ul className="grid gap-px overflow-hidden rounded-xl bg-border">
            {stays.map((h) => (
              <StayRow key={h.id} h={h} locale={locale} areaName={area.name} />
            ))}
          </ul>
        ) : (
          <Card>
            <CardContent className="grid justify-items-start gap-3">
              <p>{g.noStaysAt}</p>
              <Link href={href(locale)}>{d.seeAll}</Link>
            </CardContent>
          </Card>
        )}
      </section>

      {guides.length > 0 && (
        <section className="wrap pt-14 pb-4" aria-labelledby="guides-title">
          <h2 id="guides-title" className="mb-5 text-2xl font-extrabold tracking-tight">
            {g.guidesAt(area.name)}
          </h2>
          <GuideGrid guides={guides} locale={locale} areaName={areaName} />
        </section>
      )}
      <div className="pt-10 pb-16">
        <StopStrip locale={locale} areas={areas.filter((a) => a.code !== area.code)} />
      </div>
    </>
  )
}

/** The loop as a line of stops, each linking to its stop page. */
export function StopStrip({ locale, areas }: { locale: Locale; areas: { code: string; name: string }[] }) {
  const g = gt(locale)
  if (!areas.length) return null
  const stop =
    'inline-flex items-center gap-2 whitespace-nowrap rounded-full py-2 pr-4 pl-2.5 font-medium text-foreground no-underline hover:bg-card'
  return (
    <nav aria-label={g.stopsTitle}>
      <div className="wrap">
        <p className="mb-3 font-bold">{g.otherStops}</p>
        <ol className="flex flex-wrap gap-y-1 pb-3">
          {areas.map((a, i) => (
            <li
              key={a.code}
              className={cn('relative shrink-0', i > 0 && 'before:absolute before:top-[1.15rem] before:-left-3 before:w-3 before:border-t-2 before:border-dashed before:border-stone-2')}
            >
              <Link href={stopPath(locale, a.code)} className={cn(stop, 'group mr-4')}>
                <span className="size-3 rounded-full border-2 border-primary bg-background" aria-hidden="true" />
                {a.name}
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  )
}
