import type { Metadata } from 'next'
import { CABIN_KINDS } from '@/lib/bus'
import Link from 'next/link'
import { Badge } from '../components/ui/badge'
import { Card, CardContent } from '../components/ui/card'
import { BusSearchForm } from '../components/BusSearchForm'
import { parseBusSearch, busSearchQuery, type BusSearch } from '../busSearch'
import { searchBusTrips, type BusTripRow } from '../data'
import { busPath, dayLabel, formatVND, kindLabel, t, type Locale } from '../i18n'
import { alternates, pageOpenGraph } from '../meta'
import { gt } from '../guideText'
import { cn } from '../utils'

type SP = Record<string, string | string[] | undefined>

export const busListMetadata = (locale: Locale): Metadata => ({
  title: t(locale).bus.title,
  description: gt(locale).busDescription,
  openGraph: pageOpenGraph(locale, { title: t(locale).bus.title, description: gt(locale).busDescription, url: busPath(locale) }),
  alternates: {
    ...alternates(locale, '/'),
    canonical: busPath(locale),
    languages: { vi: busPath('vi'), en: busPath('en'), 'x-default': busPath('vi') },
  },
})

export const tripSummary = (s: BusSearch, locale: Locale): string => {
  const b = t(locale).bus
  return s.trip === 'round_trip' && s.ret
    ? `${b.roundTrip} · ${b.legRound(dayLabel(s.day, locale), dayLabel(s.ret, locale))}`
    : `${s.dir === 'outbound' ? b.outbound : b.returnDir} · ${dayLabel(s.day, locale)}`
}

export async function BusListPage({ locale, searchParams }: { locale: Locale; searchParams: SP }) {
  const b = t(locale).bus
  const s = parseBusSearch(searchParams)
  const rows = await searchBusTrips(s, locale)
  const kinds = [...CABIN_KINDS]

  return (
    <>
      <section className="karst-edge bg-primary text-primary-foreground">
        <div className="wrap pt-10 pb-16">
          <h1 className="max-w-[20ch] text-4xl leading-[1.1] font-extrabold tracking-tight text-balance sm:text-5xl">{b.title}</h1>
          <p className="mt-4 max-w-[60ch] text-lg text-indigo-tint">{b.lede}</p>
        </div>
      </section>

      <section className="wrap pt-6 pb-16">
        <Card className="mb-8 px-3 py-4 sm:p-5">
          <BusSearchForm locale={locale} s={s} action={busPath(locale)} kinds={kinds} showSort />
          {!s.valid && (
            <p className="mt-3 font-bold text-highlight" role="alert">
              {b.searchError}
            </p>
          )}
        </Card>

        <h2 className="mb-5 text-2xl font-extrabold tracking-tight" aria-live="polite">
          {tripSummary(s, locale)} · {t(locale).guests(s.n)}
        </h2>

        {rows.length === 0 ? (
          <Card>
            <CardContent>
              <p>{b.noRoutes}</p>
            </CardContent>
          </Card>
        ) : (
          <ul className="grid gap-4">
            {rows.map((row) => (
              <TripRow key={row.route.id} row={row} s={s} locale={locale} />
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

function TripRow({ row, s, locale }: { row: BusTripRow; s: BusSearch; locale: Locale }) {
  const b = t(locale).bus
  const { route } = row
  const link = `${busPath(locale, route.id)}?${busSearchQuery(s)}`
  const [from, to] = s.trip === 'one_way' && s.dir === 'return' ? [route.destinationName, route.origin] : [route.origin, route.destinationName]
  return (
    <li>
      <Card className="gap-4 px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
          <div>
            <h3 className="text-xl font-bold leading-snug">
              <Link href={link} className="text-foreground no-underline hover:underline">
                {route.operator.name}
              </Link>
            </h3>
            <p className="text-muted-foreground">
              {from} → {to}
              {route.durationHours ? ` · ${b.hours(route.durationHours)}` : ''}
            </p>
            {route.operator.isDemo && <Badge variant="accent" className="mt-1.5">{t(locale).demo}</Badge>}
          </div>
          <div className="text-right">
            <p className="text-3xl font-extrabold tracking-tight text-primary tabular-nums">{row.departure}</p>
            {row.returnDeparture && (
              <p className="text-sm text-muted-foreground">{b.returnAt(row.returnDeparture)}</p>
            )}
          </div>
        </div>
        <ul className="grid gap-px overflow-hidden rounded-md bg-border">
          {row.quotes.map((q) => (
            <li
              key={q.kind}
              className={cn(
                'grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 bg-card px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto_auto]',
                !q.bookable && 'text-muted-foreground',
              )}
            >
              <div>
                <p className="font-bold">{kindLabel(locale, q.kind)}</p>
                <p className="text-sm text-muted-foreground">
                  {b.fits(q.personsPerCabin)} · {formatVND(q.farePerCabin, locale)}
                  {b.perCabin}
                </p>
              </div>
              <p className={cn('text-sm sm:text-right', q.bookable ? (q.available <= 2 ? 'font-bold text-highlight' : 'text-moss') : '')}>
                {q.available <= 0 ? b.soldOut : q.bookable ? b.left(Math.min(q.available, 5)) : b.notEnough(q.cabins)}
              </p>
              <p className="col-span-2 sm:col-span-1 sm:text-right">
                <span className="text-sm text-muted-foreground">{b.cabins(q.cabins)} · </span>
                <strong className={cn('text-lg font-extrabold', q.bookable ? 'text-primary' : 'line-through decoration-1')}>
                  {formatVND(q.total, locale)}
                </strong>
              </p>
            </li>
          ))}
        </ul>
        <Link href={link} className="justify-self-start font-bold">
          {b.details}
        </Link>
      </Card>
    </li>
  )
}
