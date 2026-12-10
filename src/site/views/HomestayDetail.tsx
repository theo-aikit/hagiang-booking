import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { RichText } from '@payloadcms/richtext-lexical/react'
import type { RoomType } from '@/payload-types'
import { checkRange, roomCalendars } from '@/lib/availability'
import { addDays, nightsBetween, todayVN } from '@/lib/days'
import { INVENTORY_WINDOW_DAYS } from '@/lib/inventory'
import { getPayloadClient } from '@/lib/payload'
import { shownUnits, type NightQuote } from '@/lib/pricing'
import { dayLabel, formatShortVND, formatVND, href, monthLabel, t, type Locale } from '../i18n'
import { fromPrice, getHomestay, getLoopAreas } from '../data'
import { alternates, firstParam } from '../meta'
import { FromPrice, Placeholder } from './HomestayList'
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
  return {
    title: data.provider.name,
    description: data.provider.shortDescription ?? undefined,
    alternates: alternates(locale, `/homestay/${data.provider.slug}`),
  }
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/
const monthOf = (day: string) => day.slice(0, 7)
const nextMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}
const prevMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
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

  const calStep = 'grid size-11 place-items-center rounded-full text-2xl text-primary no-underline hover:bg-muted'

  return (
    <article className="pt-6 pb-16">
      <div className="wrap">
        <Link className="mb-5 inline-block font-medium before:content-['‹_']" href={href(locale)}>
          {d.back}
        </Link>
        <header className="mb-6 grid justify-items-start gap-2">
          {areaName && <p className="text-sm font-bold text-moss">{areaName}</p>}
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
            <Card id="calendar" role="region" className="gap-0 px-3 py-4 sm:p-5" aria-labelledby="calendar-title">
              <h2 id="calendar-title" className="mb-1 text-2xl font-extrabold tracking-tight">{d.calendarTitle}</h2>
              <p className="mb-4 text-muted-foreground">
                {d.calendarFor} <strong className="text-foreground">{room.name}</strong>
              </p>
              <div className="mb-3 flex items-center justify-between">
                {month > firstMonth ? (
                  <Link href={`${query({ month: prevMonth(month) })}#calendar`} aria-label={d.prevMonth} className={calStep}>‹</Link>
                ) : (
                  <span className="size-11" aria-hidden="true" />
                )}
                <h3 className="text-xl font-extrabold">{monthLabel(month, locale)}</h3>
                {month < lastMonth ? (
                  <Link href={`${query({ month: nextMonth(month) })}#calendar`} aria-label={d.nextMonth} className={calStep}>›</Link>
                ) : (
                  <span className="size-11" aria-hidden="true" />
                )}
              </div>
              <MonthGrid
                locale={locale}
                month={month}
                nights={calendar}
                selFrom={stay?.ok ? stay.from : undefined}
                selTo={stay?.ok ? stay.to : undefined}
                dayLink={(day) => `${query({ checkIn: day, checkOut: addDays(day, 1), qty })}#stay`}
              />
              <Legend locale={locale} />
              <p className="mt-3 max-w-[65ch] text-sm text-muted-foreground">{d.priceNote}</p>
            </Card>
          )}
        </div>

        <aside id="stay" aria-labelledby="stay-title" className="min-[860px]:sticky min-[860px]:top-4">
        <Card className="gap-0 border-t-[6px] border-t-primary px-3 py-4 sm:p-5">
          <h2 id="stay-title" className="mb-4 text-xl font-extrabold">{d.stayTitle}</h2>
          <form method="get" action={`${base}#stay`} className="grid grid-cols-2 gap-3">
            {room && <input type="hidden" name="room" value={room.id} />}
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor="checkIn">{d.checkIn}</Label>
              <Input id="checkIn" className="px-2" type="date" name="checkIn" min={today} max={lastDay} defaultValue={checkIn} required />
            </div>
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor="checkOut">{d.checkOut}</Label>
              <Input id="checkOut" className="px-2" type="date" name="checkOut" min={addDays(today, 1)} max={addDays(lastDay, 1)} defaultValue={checkOut} required />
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

/** Cell look per price tier: the darker the indigo, the higher the price. */
const CELL_TONE = {
  weekday: 'bg-card border-stone-2 text-foreground',
  weekend: 'bg-indigo-tint border-indigo-tint text-foreground',
  holiday: 'bg-primary border-primary text-primary-foreground',
  override: 'bg-card border-2 border-primary text-foreground',
  none: 'hatched border-stone-2 text-muted-foreground',
} as const

function MonthGrid({
  locale,
  month,
  nights,
  selFrom,
  selTo,
  dayLink,
}: {
  locale: Locale
  month: string
  nights: NightQuote[]
  selFrom?: string
  selTo?: string
  dayLink: (day: string) => string
}) {
  const d = t(locale)
  const byDay = new Map(nights.map((n) => [n.day, n]))
  const first = `${month}-01`
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7
  const slots: (string | null)[] = Array.from({ length: lead }, () => null)
  for (let day = first; day.startsWith(month); day = addDays(day, 1)) slots.push(day)
  while (slots.length % 7) slots.push(null)
  const weeks = Array.from({ length: slots.length / 7 }, (_, i) => slots.slice(i * 7, i * 7 + 7))
  const base = 'grid h-full min-w-0 content-between overflow-hidden rounded-md border p-1 text-xs leading-tight no-underline sm:p-1.5'

  const cell = (day: string) => {
    const n = byDay.get(day)
    const dom = Number(day.slice(8))
    if (!n) {
      return (
        <span className={cn(base, 'border-dashed border-stone-2 text-[#8a9086]')}>
          <span className="font-bold">{dom}</span>
        </span>
      )
    }
    const left = shownUnits(n.available)
    const tone = n.available > 0 ? n.kind : 'none'
    const few = n.available > 0 && n.available <= 2
    const inStay = Boolean(selFrom && selTo && day >= selFrom && day < selTo)
    const leftCls = cn(
      'text-[0.7rem]',
      tone === 'holiday' ? 'text-indigo-tint' : 'text-muted-foreground',
      few && (tone === 'holiday' ? 'font-bold text-pink-200' : 'font-bold text-highlight'),
      !few && tone !== 'none' && 'hidden sm:block',
    )
    const cls = cn(base, CELL_TONE[tone], inStay && 'shadow-[inset_0_-5px_0_var(--pink)]')
    if (n.available <= 0) {
      return (
        <span className={cls}>
          <span className="font-bold">{dom}</span>
          <span className={leftCls}>{d.soldOut}</span>
        </span>
      )
    }
    return (
      <Link
        href={dayLink(day)}
        className={cn(cls, 'hover:outline-2 hover:-outline-offset-1 hover:outline-indigo-2')}
        aria-label={`${dayLabel(day, locale)}: ${formatVND(n.price, locale)}, ${d.roomsLeft(left)}`}
      >
        <span className="font-bold" aria-hidden="true">{dom}</span>
        <span className="text-[0.7rem] font-extrabold tracking-tighter min-[360px]:text-[0.78rem] sm:text-[0.95rem]" aria-hidden="true">{formatShortVND(n.price, locale)}</span>
        <span className={leftCls} aria-hidden="true">{d.roomsLeft(left)}</span>
      </Link>
    )
  }

  return (
    <table className="-mx-0.5 w-[calc(100%+4px)] table-fixed border-separate border-spacing-0.5 sm:-mx-1 sm:w-[calc(100%+8px)] sm:border-spacing-1">
      <caption className="sr-only">{monthLabel(month, locale)}</caption>
      <thead>
        <tr>
          {d.weekdays.map((w) => (
            <th key={w} scope="col" className="pb-1.5 text-center text-sm font-bold text-muted-foreground">{w}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week, i) => (
          <tr key={i}>
            {week.map((day, j) => (
              <td key={day ?? `blank-${i}-${j}`} className="h-[58px] p-0 align-top sm:h-[72px]">{day ? cell(day) : null}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Legend({ locale }: { locale: Locale }) {
  const l = t(locale).legend
  return (
    <ul className="mt-4 mb-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
      {(['weekday', 'weekend', 'holiday', 'override', 'none'] as const).map((k) => (
        <li key={k} className="flex items-center gap-1.5">
          <span className={cn('inline-block size-[18px] rounded border', CELL_TONE[k])} aria-hidden="true" />
          {l[k]}
        </li>
      ))}
    </ul>
  )
}
