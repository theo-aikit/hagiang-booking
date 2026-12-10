import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { RichText } from '@payloadcms/richtext-lexical/react'
import type { RoomType } from '@/payload-types'
import { checkRange, MAX_RANGE_DAYS, roomCalendars } from '@/lib/availability'
import { addDays, nightsBetween, todayVN } from '@/lib/days'
import { INVENTORY_WINDOW_DAYS } from '@/lib/inventory'
import { getPayloadClient } from '@/lib/payload'
import { shownUnits } from '@/lib/pricing'
import { dayLabel, formatVND, href, stopPath, t, type Locale } from '../i18n'
import { fromPrice, getHomestay, getLoopAreas } from '../data'
import { AddToCart } from '../cart/AddToCart'
import { StayDates } from '../components/StayDates'
import { absolute, alternates, demoRobots, firstParam, pageMeta, pageOpenGraph } from '../meta'
import { gt } from '../guideText'
import { JsonLd, breadcrumbLd } from '../components/JsonLd'
import { FromPrice, Placeholder } from './HomestayList'
import { CalendarCard } from '../components/PriceCalendar'
import { MONTH_RE, monthOf, nextMonth, prevMonth } from '../months'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Label } from '../components/ui/label'
import { cn } from '../utils'

type SP = Record<string, string | string[] | undefined>

export const homestayDetailMetadata = async (locale: Locale, slug: string): Promise<Metadata> => {
  const data = await getHomestay(slug, locale)
  if (!data) return {}
  const title = data.provider.name
  const description = data.provider.shortDescription ?? undefined
  return pageMeta({
    title,
    description,
    alternates: alternates(locale, `/homestay/${data.provider.slug}`),
    openGraph: pageOpenGraph(locale, { title, description, url: href(locale, `/homestay/${data.provider.slug}`), image: data.images[0] }),
    robots: demoRobots(data.provider.isDemo),
  })
}

export async function HomestayDetailPage({ locale, slug, searchParams }: { locale: Locale; slug: string; searchParams: SP }) {
  const d = t(locale)
  const data = await getHomestay(slug, locale)
  if (!data) notFound()
  const { provider, images, rooms } = data
  const payload = await getPayloadClient()
  const areas = await getLoopAreas(locale)
  const areaName = areas.find((a) => a.code === provider.area)?.name

  const today = todayVN()
  const lastDay = addDays(today, INVENTORY_WINDOW_DAYS - 1)
  const firstMonth = monthOf(today)
  const lastMonth = monthOf(lastDay)

  // Stay quote (checkIn/checkOut/qty from the GET form or a calendar click).
  const checkIn = firstParam(searchParams.checkIn)
  const checkOut = firstParam(searchParams.checkOut)
  const qty = Math.min(10, Math.max(1, Number(firstParam(searchParams.qty)) || 1))
  const stay = checkIn || checkOut ? checkRange(checkIn, checkOut, today) : undefined
  const stayQuotes = stay?.ok ? await roomCalendars(payload, rooms.map((r) => r.id), stay.from, stay.to) : {}

  // Calendar month and room.
  const wantMonth = firstParam(searchParams.month)
  let month = wantMonth && MONTH_RE.test(wantMonth) ? wantMonth : stay?.ok ? monthOf(stay.from) : firstMonth
  if (month < firstMonth) month = firstMonth
  if (month > lastMonth) month = lastMonth
  const room = rooms.find((r) => String(r.id) === firstParam(searchParams.room)) ?? rooms[0]
  const monthStart = `${month}-01`
  const calFrom = monthStart < today ? today : monthStart
  const calTo = [`${nextMonth(month)}-01`, addDays(lastDay, 1)].sort()[0]
  const calendar = room && calTo > calFrom ? ((await roomCalendars(payload, [room.id], calFrom, calTo))[String(room.id)] ?? []) : []

  const base = href(locale, `/homestay/${provider.slug}`)
  const query = (over: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams()
    const all = { room: room?.id, month, checkIn: stay?.ok ? checkIn : undefined, checkOut: stay?.ok ? checkOut : undefined, qty: stay?.ok ? qty : undefined, ...over }
    for (const [k, v] of Object.entries(all)) if (v !== undefined && v !== '') p.set(k, String(v))
    return `${base}?${p.toString()}`
  }

  return (
    <article className="pt-6 pb-16">
      <JsonLd data={lodgingLd(locale, data, areaName)} />
      <JsonLd
        data={breadcrumbLd([
          { name: gt(locale).home, url: absolute(href(locale)) },
          ...(areaName && provider.area ? [{ name: areaName, url: absolute(stopPath(locale, provider.area)) }] : []),
          { name: provider.name, url: absolute(href(locale, `/homestay/${provider.slug}`)) },
        ])}
      />
      <div className="wrap">
        <Link className="mb-5 inline-block font-medium before:content-['‹_']" href={href(locale)}>
          {d.back}
        </Link>
        <header className="mb-6 grid justify-items-start gap-2">
          {areaName && provider.area && (
            <p className="text-sm font-bold text-moss">
              <Link href={stopPath(locale, provider.area)} className="text-moss">
                {areaName}
              </Link>
            </p>
          )}
          <h1 className="text-4xl leading-[1.1] font-extrabold tracking-tight text-balance sm:text-5xl lg:text-6xl">{provider.name}</h1>
          {provider.isDemo && <Badge variant="accent">{d.demo}</Badge>}
          {provider.shortDescription && <p className="max-w-[60ch] text-xl text-muted-foreground">{provider.shortDescription}</p>}
        </header>
      </div>

      <div
        className={cn(
          'wrap mb-8 grid gap-2',
          images.length > 1 ? 'h-60 sm:h-[clamp(220px,40vw,420px)] sm:grid-cols-[2fr_1fr] sm:grid-rows-2' : 'h-36 sm:h-48',
        )}
      >
        {images.length ? (
          images.slice(0, 3).map((img, i) => (
            <div key={img.id} className={cn('relative overflow-hidden rounded-md bg-indigo-tint', i === 0 ? 'sm:row-span-2' : 'hidden sm:block')}>
              <Image src={img.url!} alt={img.alt} fill sizes={i === 0 ? '(max-width: 640px) 100vw, 66vw' : '33vw'} priority={i === 0} className="object-cover" />
            </div>
          ))
        ) : (
          <div className="relative overflow-hidden rounded-md">
            <Placeholder label={areaName} />
          </div>
        )}
      </div>

      <div className="wrap grid items-start gap-10 min-[860px]:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 gap-10">
          {provider.description && (
            <div className="max-w-[68ch] [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mt-4 [&_h3]:font-bold [&_ol]:list-decimal [&_ol]:pl-5 [&_p+p]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
              <RichText data={provider.description as Parameters<typeof RichText>[0]['data']} />
            </div>
          )}

          <section aria-labelledby="rooms-title">
            <h2 id="rooms-title" className="mb-5 text-2xl font-extrabold tracking-tight">{d.rooms}</h2>
            <ul className="grid gap-2">
              {rooms.map((r) => (
                <RoomRow key={r.id} r={r} locale={locale} selected={r.id === room?.id} link={`${query({ room: r.id })}#calendar`} />
              ))}
            </ul>
          </section>

          {room && (
            <CalendarCard
              locale={locale}
              title={d.calendarTitle}
              subject={room.name}
              month={month}
              prevHref={month > firstMonth ? `${query({ month: prevMonth(month) })}#calendar` : undefined}
              nextHref={month < lastMonth ? `${query({ month: nextMonth(month) })}#calendar` : undefined}
              nights={calendar}
              selFrom={stay?.ok ? stay.from : undefined}
              selTo={stay?.ok ? stay.to : undefined}
              dayLink={(day) => `${query({ checkIn: day, checkOut: addDays(day, 1), qty })}#stay`}
              note={d.priceNote}
            />
          )}
        </div>

        <aside id="stay" aria-labelledby="stay-title" className="min-[860px]:sticky min-[860px]:top-4">
        <Card className="gap-0 border-t-[6px] border-t-primary px-3 py-4 sm:p-5">
          <h2 id="stay-title" className="mb-4 text-xl font-extrabold">{d.stayTitle}</h2>
          <form method="get" action={`${base}#stay`} className="grid grid-cols-2 gap-3">
            {room && <input type="hidden" name="room" value={room.id} />}
            <div className="col-span-2">
              <StayDates locale={locale} today={today} lastNight={lastDay} maxNights={MAX_RANGE_DAYS} checkIn={stay?.ok ? checkIn : undefined} checkOut={stay?.ok ? checkOut : undefined} />
            </div>
            <div className="col-span-2 grid gap-1.5">
              <Label htmlFor="qty">{d.quantity}</Label>
              <Input id="qty" type="number" name="qty" min={1} max={10} defaultValue={qty} inputMode="numeric" />
            </div>
            <Button type="submit" className="col-span-2">{d.showPrice}</Button>
          </form>
          {stay && !stay.ok && <p className="mt-3 font-bold text-highlight" role="alert">{d.stayError}</p>}
          {stay?.ok && (
            <div className="mt-5 border-t pt-4" aria-live="polite">
              <p className="mb-2 font-bold">
                {dayLabel(stay.from, locale)} – {dayLabel(stay.to, locale)} · {d.nights(nightsBetween(stay.from, stay.to).length)}
              </p>
              <ul className="grid gap-3">
                {rooms.map((r) => {
                  const nights = stayQuotes[String(r.id)] ?? []
                  const min = nights.length ? Math.min(...nights.map((n) => n.available)) : 0
                  const ok = nights.length > 0 && min >= qty
                  const total = nights.reduce((s, n) => s + n.price, 0) * qty
                  return (
                    <li key={r.id} className="grid gap-0.5">
                      <span className="text-sm">{qty > 1 ? `${qty} × ${r.name}` : r.name}</span>
                      {ok ? (
                        <>
                          <strong className="text-xl font-extrabold text-primary">{formatVND(total, locale)}</strong>
                          <span className="text-sm text-moss">{d.available(shownUnits(min))}</span>
                          <AddToCart
                            locale={locale}
                            line={{
                              kind: 'room',
                              roomTypeId: r.id,
                              checkIn: stay.from,
                              checkOut: stay.to,
                              quantity: qty,
                              unitTotal: total / qty,
                              title: `${provider.name} · ${r.name}`,
                              providerId: provider.id,
                              providerName: provider.name,
                              depositPercent: provider.depositPercent ?? null,
                              href: query({ room: r.id }),
                            }}
                          />
                        </>
                      ) : (
                        <span className="text-sm text-muted-foreground">{d.notAvailable}</span>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
          {typeof provider.depositPercent === 'number' && <p className="mt-3 text-sm text-muted-foreground">{d.deposit(provider.depositPercent)}</p>}
          <p className="mt-3 text-sm text-muted-foreground">{d.bookingSoon}</p>
        </Card>
        </aside>
      </div>

      {provider.amenities?.length ? (
        <section className="wrap mt-12" aria-labelledby="amenities-title">
          <h2 id="amenities-title" className="mb-5 text-2xl font-extrabold tracking-tight">{d.amenities}</h2>
          <ul className="flex flex-wrap gap-2">
            {provider.amenities.map((a) => (
              <li key={a}>
                <Badge variant="outline" className="bg-card px-3.5 py-1.5 text-sm font-normal">{d.amenity[a] ?? a}</Badge>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  )
}

function RoomRow({ r, locale, selected, link }: { r: RoomType; locale: Locale; selected: boolean; link: string }) {
  const d = t(locale)
  return (
    <li
      className={cn(
        'flex flex-col items-start gap-1.5 rounded-md border-l-4 border-transparent bg-card px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4',
        selected && 'border-highlight',
      )}
    >
      <div>
        <h3 className="font-bold">
          <Link href={link} aria-current={selected ? 'true' : undefined} className="text-foreground">{r.name}</Link>
        </h3>
        <p className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span>{d.guests(r.capacity)}</span>
          {r.bedType && <span>{r.bedType}</span>}
          {r.breakfastIncluded && <span>{d.breakfast}</span>}
        </p>
      </div>
      <FromPrice amount={fromPrice(r)} locale={locale} className="sm:text-right" />
    </li>
  )
}

/**
 * schema.org LodgingBusiness from public fields only: never contact, bank or commission
 * (those are staff-only and not even loaded with public access).
 */
const lodgingLd = (locale: Locale, data: NonNullable<Awaited<ReturnType<typeof getHomestay>>>, areaName?: string) => {
  const { provider, images, rooms } = data
  const prices = rooms.map(fromPrice).filter((n) => n > 0)
  const geo = (provider as { geo?: { lat?: number | null; lng?: number | null } | null }).geo
  return {
    '@context': 'https://schema.org',
    '@type': 'LodgingBusiness',
    name: provider.name,
    description: provider.shortDescription ?? undefined,
    url: absolute(href(locale, `/homestay/${provider.slug}`)),
    image: images.length ? images.slice(0, 5).map((i) => absolute(i.url!)) : undefined,
    address: {
      '@type': 'PostalAddress',
      streetAddress: provider.address ?? undefined,
      addressLocality: areaName,
      addressRegion: locale === 'vi' ? 'Hà Giang' : 'Ha Giang',
      addressCountry: 'VN',
    },
    geo: geo?.lat != null && geo?.lng != null ? { '@type': 'GeoCoordinates', latitude: geo.lat, longitude: geo.lng } : undefined,
    priceRange: prices.length ? `${Math.min(...prices)}–${Math.max(...prices)} VND` : undefined,
    currenciesAccepted: 'VND',
    amenityFeature: (provider.amenities ?? []).map((a) => ({ '@type': 'LocationFeatureSpecification', name: t(locale).amenity[a] ?? a, value: true })),
  }
}
