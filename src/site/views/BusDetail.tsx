import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { quoteBus, tripLegs } from '@/lib/bus'
import { busCalendar, busLegAvailability } from '@/lib/busAvailability'
import { addDays, todayVN } from '@/lib/days'
import { INVENTORY_WINDOW_DAYS } from '@/lib/inventory'
import { getPayloadClient } from '@/lib/payload'
import type { Direction } from '@/lib/sku'
import { AddToCart } from '../cart/AddToCart'
import { BusSearchForm } from '../components/BusSearchForm'
import { CalendarCard } from '../components/PriceCalendar'
import { Badge } from '../components/ui/badge'
import { Card } from '../components/ui/card'
import { busSearchQuery, parseBusSearch } from '../busSearch'
import { getBusRoute } from '../data'
import { busPath, formatVND, kindLabel, t, type Locale } from '../i18n'
import { demoRobots, firstParam, pageMeta, pageOpenGraph } from '../meta'
import { MONTH_RE, monthOf, nextMonth, prevMonth } from '../months'
import { cn } from '../utils'
import { tripSummary } from './BusList'

type SP = Record<string, string | string[] | undefined>

const parseId = (raw: string): number | null => (/^\d{1,9}$/.test(raw) ? Number(raw) : null)

export const busDetailMetadata = async (locale: Locale, rawId: string): Promise<Metadata> => {
  const id = parseId(rawId)
  const route = id ? await getBusRoute(id, locale) : null
  if (!route) return {}
  const title = `${route.operator.name}: ${route.origin} ⇄ ${route.destinationName}`
  const description =
    locale === 'vi'
      ? `Xe ${route.operator.name} ${route.origin} ⇄ ${route.destinationName}: giờ chạy, loại cabin, giá và số chỗ còn. Gửi yêu cầu đặt miễn phí, cọc sau khi nhà xe xác nhận.`
      : `${route.operator.name} bus ${route.origin} ⇄ ${route.destinationName}: departures, cabins, prices and seats left. Free booking request; pay the deposit after the operator confirms.`
  return pageMeta({
    title,
    description,
    openGraph: pageOpenGraph(locale, { title, description, url: busPath(locale, route.id) }),
    robots: demoRobots(route.operator.isDemo),
    alternates: {
      canonical: busPath(locale, route.id),
      languages: { vi: busPath('vi', route.id), en: busPath('en', route.id), 'x-default': busPath('vi', route.id) },
    },
  })
}

export async function BusDetailPage({ locale, rawId, searchParams }: { locale: Locale; rawId: string; searchParams: SP }) {
  const d = t(locale)
  const b = d.bus
  const id = parseId(rawId)
  const route = id ? await getBusRoute(id, locale) : null
  if (!route) notFound()
  const payload = await getPayloadClient()
  const s = parseBusSearch(searchParams)
  const base = busPath(locale, route.id)

  // Quote for the searched trip.
  const legs = tripLegs(s.trip, s.dir, s.day, s.ret)
  const runs = (dir: Direction) => Boolean(dir === 'outbound' ? route.outboundDeparture : route.returnDeparture)
  const legsRun = legs.every((l) => runs(l.direction))
  const avail = legsRun ? await busLegAvailability(payload, [route], legs) : new Map<string, number>()
  const quotes = route.cabins.map((c) =>
    quoteBus(c, s.trip, s.n, legsRun ? legs.map((l) => avail.get(`${route.id}:${c.kind}:${l.direction}:${l.day}`) ?? 0) : []),
  )

  // Calendar: cabin kind, direction and month from the query.
  const today = todayVN()
  const lastDay = addDays(today, INVENTORY_WINDOW_DAYS - 1)
  const hasKind = (k?: string) => route.cabins.find((c) => c.kind === k)?.kind
  const calKind = hasKind(firstParam(searchParams.cal)) ?? hasKind(s.kind) ?? route.cabins[0]?.kind
  const calDir: Direction = firstParam(searchParams.cdir) === 'return' && runs('return') ? 'return' : runs('outbound') ? 'outbound' : 'return'
  const wantMonth = firstParam(searchParams.month)
  let month = wantMonth && MONTH_RE.test(wantMonth) ? wantMonth : monthOf(s.day)
  if (month < monthOf(today)) month = monthOf(today)
  if (month > monthOf(lastDay)) month = monthOf(lastDay)
  const calFrom = `${month}-01` < today ? today : `${month}-01`
  const calTo = [`${nextMonth(month)}-01`, addDays(lastDay, 1)].sort()[0]
  const calendar = calKind && calTo > calFrom ? await busCalendar(payload, route, calKind, calDir, calFrom, calTo) : []
  const link = (over: Record<string, string | number | undefined>) =>
    `${base}?${busSearchQuery(s, { cal: calKind, cdir: calDir, month, ...over })}`
  // A calendar click picks that leg's date and keeps the trip type; a round trip keeps ret after day.
  const pickDay = (day: string): Record<string, string | undefined> => {
    if (s.trip === 'one_way') return { trip: 'one_way', dir: calDir, day, ret: undefined }
    if (calDir === 'outbound') return { day, ret: s.ret && s.ret > day ? s.ret : addDays(day, 1) }
    return day > s.day ? { ret: day } : { day: addDays(day, -1) < today ? today : addDays(day, -1), ret: day > today ? day : addDays(today, 1) }
  }
  const dirLabel = (dir: Direction) => (dir === 'outbound' ? b.outbound : b.returnDir)

  const pickupGroups: { city: string; points: NonNullable<typeof route.pickupPoints> }[] = []
  for (const p of route.pickupPoints ?? []) {
    const g = pickupGroups.find((x) => x.city === p.province)
    if (g) g.points.push(p)
    else pickupGroups.push({ city: p.province, points: [p] })
  }

  return (
    <article className="pt-6 pb-16">
      <div className="wrap">
        <Link className="mb-5 inline-block font-medium before:content-['‹_']" href={`${busPath(locale)}?${busSearchQuery(s)}`}>
          {b.back}
        </Link>
        <header className="mb-8 grid justify-items-start gap-2">
          <p className="text-sm font-bold text-moss">
            {route.origin} ⇄ {route.destinationName}
          </p>
          <h1 className="text-4xl leading-[1.1] font-extrabold tracking-tight text-balance sm:text-5xl">{route.operator.name}</h1>
          {route.operator.isDemo && <Badge variant="accent">{d.demo}</Badge>}
          <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-lg">
            {route.outboundDeparture && (
              <li>
                {b.outbound}: <strong className="tabular-nums">{route.outboundDeparture}</strong>
              </li>
            )}
            {route.returnDeparture && (
              <li>
                {b.returnDir}: <strong className="tabular-nums">{route.returnDeparture}</strong>
              </li>
            )}
            {route.durationHours ? <li className="text-muted-foreground">{b.hours(route.durationHours)}</li> : null}
          </ul>
          {route.notes && <p className="max-w-[60ch] text-muted-foreground">{route.notes}</p>}
        </header>
      </div>

      <div className="wrap grid items-start gap-10 min-[860px]:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid min-w-0 gap-10">
          <section aria-labelledby="cabins-title">
            <h2 id="cabins-title" className="mb-5 text-2xl font-extrabold tracking-tight">{b.cabinsTitle}</h2>
            <ul className="grid gap-2">
              {route.cabins.map((c) => (
                <li
                  key={c.kind}
                  className={cn(
                    'flex flex-col items-start gap-1.5 rounded-md border-l-4 border-transparent bg-card px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between',
                    c.kind === calKind && 'border-highlight',
                  )}
                >
                  <div>
                    <h3 className="font-bold">
                      <Link href={`${link({ cal: c.kind })}#calendar`} aria-current={c.kind === calKind ? 'true' : undefined} className="text-foreground">
                        {kindLabel(locale, c.kind)}
                      </Link>
                    </h3>
                    <p className="text-sm text-muted-foreground">{b.fits(c.personsPerCabin)}</p>
                  </div>
                  <p className="text-sm text-muted-foreground sm:text-right">
                    <strong className="text-lg font-extrabold text-primary">{formatVND(c.oneWayPrice, locale)}</strong>
                    {b.perCabin} · {b.oneWay.toLowerCase()}
                    <br />
                    {formatVND(c.roundTripPrice ?? c.oneWayPrice * 2, locale)}
                    {b.perCabin} · {b.roundTripPrice}
                  </p>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="pickup-title">
            <h2 id="pickup-title" className="mb-5 text-2xl font-extrabold tracking-tight">{b.pickup}</h2>
            {pickupGroups.length ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {pickupGroups.map((g) => (
                  <Card key={g.city} className="gap-3 px-4 py-4">
                    <h3 className="font-bold">{b.pickupFor(g.city)}</h3>
                    <ul className="grid gap-2">
                      {g.points.map((p, i) => (
                        <li key={p.id ?? i} className="text-sm">
                          {p.address}
                          <span className="block text-muted-foreground">
                            {p.surcharge ? b.surcharge(formatVND(p.surcharge, locale)) : b.noSurcharge}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </Card>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground">{b.noPickup}</p>
            )}
          </section>

          {calKind && (
            <div className="grid gap-3">
              <nav aria-label={b.direction} className="flex flex-wrap gap-2">
                {(['outbound', 'return'] as const)
                  .filter(runs)
                  .map((dir) => (
                    <Link
                      key={dir}
                      href={`${link({ cdir: dir })}#calendar`}
                      aria-current={dir === calDir ? 'page' : undefined}
                      className="rounded-full border px-4 py-1.5 text-sm font-medium text-foreground no-underline hover:bg-card aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
                    >
                      {dirLabel(dir)}
                    </Link>
                  ))}
              </nav>
              <CalendarCard
                locale={locale}
                title={b.calendarTitle}
                subject={b.calendarSubject(kindLabel(locale, calKind), dirLabel(calDir))}
                month={month}
                prevHref={month > monthOf(today) ? `${link({ month: prevMonth(month) })}#calendar` : undefined}
                nextHref={month < monthOf(lastDay) ? `${link({ month: nextMonth(month) })}#calendar` : undefined}
                nights={calendar}
                selFrom={calDir === legs[0].direction ? legs[0].day : legs[1]?.day}
                selTo={addDays((calDir === legs[0].direction ? legs[0].day : legs[1]?.day) ?? s.day, 1)}
                dayLink={(day) => `${base}?${busSearchQuery(s, { ...pickDay(day), cal: calKind, cdir: calDir, month })}#quote`}
                note={b.priceNote}
                legend={['busDay', 'busNone']}
              />
            </div>
          )}
        </div>

        <aside id="quote" aria-labelledby="quote-title" className="min-[860px]:sticky min-[860px]:top-4">
          <Card className="gap-0 border-t-[6px] border-t-primary px-3 py-4 sm:p-5">
            <h2 id="quote-title" className="mb-4 text-xl font-extrabold">{b.quoteTitle}</h2>
            <BusSearchForm locale={locale} s={s} action={`${base}#quote`} kinds={route.cabins.map((c) => c.kind)} compact />
            {!s.valid && (
              <p className="mt-3 font-bold text-highlight" role="alert">
                {b.searchError}
              </p>
            )}
            <div className="mt-5 border-t pt-4" aria-live="polite">
              <p className="mb-2 font-bold">
                {tripSummary(s, locale)} · {d.guests(s.n)}
              </p>
              {!legsRun && <p className="text-sm text-muted-foreground">{b.noService}</p>}
              <ul className={cn('grid gap-3', !legsRun && 'hidden')}>
                {quotes
                  .filter((q) => !s.kind || q.kind === s.kind)
                  .map((q) => (
                    <li key={q.kind} className="grid gap-0.5">
                      <span className="text-sm">
                        {b.cabins(q.cabins)} × {kindLabel(locale, q.kind)}
                      </span>
                      {q.bookable ? (
                        <>
                          <strong className="text-xl font-extrabold text-primary">{formatVND(q.total, locale)}</strong>
                          <span className={cn('text-sm', q.available <= 2 ? 'font-bold text-highlight' : 'text-moss')}>
                            {b.left(Math.min(q.available, 5))}
                          </span>
                          {s.valid && (
                            <AddToCart
                              locale={locale}
                              line={{
                                kind: 'bus',
                                routeId: route.id,
                                cabinKind: q.kind,
                                trip: s.trip,
                                direction: s.trip === 'round_trip' ? 'outbound' : s.dir,
                                day: s.day,
                                returnDay: s.trip === 'round_trip' ? s.ret : undefined,
                                persons: s.n,
                                personsPerCabin: q.personsPerCabin,
                                farePerCabin: q.farePerCabin,
                                pickupPoints: (route.pickupPoints ?? []).map((p) => p.address),
                                title: `${route.operator.name} · ${route.name} · ${kindLabel(locale, q.kind)}`,
                                providerId: route.operator.id,
                                providerName: route.operator.name,
                                depositPercent: route.operator.depositPercent ?? null,
                                href: `${base}?${busSearchQuery(s, { kind: q.kind })}`,
                              }}
                            />
                          )}
                        </>
                      ) : (
                        <span className="text-sm text-muted-foreground">{q.available <= 0 ? b.soldOut : b.notEnough(q.cabins)}</span>
                      )}
                    </li>
                  ))}
              </ul>
            </div>
            {typeof route.operator.depositPercent === 'number' && (
              <p className="mt-3 text-sm text-muted-foreground">{b.deposit(route.operator.depositPercent)}</p>
            )}
            <p className="mt-3 text-sm text-muted-foreground">{b.bookingSoon}</p>
          </Card>
        </aside>
      </div>
    </article>
  )
}
