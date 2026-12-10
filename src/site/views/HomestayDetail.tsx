import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { RichText } from '@payloadcms/richtext-lexical/react'
import type { RoomType } from '@/payload-types'
import { checkRange, roomCalendars } from '@/lib/availability'
import { addDays, todayVN } from '@/lib/days'
import { INVENTORY_WINDOW_DAYS } from '@/lib/inventory'
import { getPayloadClient } from '@/lib/payload'
import type { NightQuote } from '@/lib/pricing'
import { dayLabel, formatShortVND, formatVND, href, monthLabel, t, type Locale } from '../i18n'
import { getHomestay, getLoopAreas } from '../data'
import { alternates, firstParam } from '../meta'
import { Placeholder } from './HomestayList'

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

  return (
    <article className="detail">
      <div className="wrap">
        <Link className="back" href={href(locale)}>
          {d.back}
        </Link>
        <header className="detail__head">
          {areaName && <p className="stay-row__area">{areaName}</p>}
          <h1 className="detail__title">{provider.name}</h1>
          {provider.isDemo && <span className="badge">{d.demo}</span>}
          {provider.shortDescription && <p className="detail__lede">{provider.shortDescription}</p>}
        </header>
      </div>

      <div className="wrap detail__gallery">
        {images.length ? (
          images.slice(0, 3).map((img, i) => (
            <div key={img.id} className={`detail__photo detail__photo--${i}`}>
              <Image src={img.url!} alt={img.alt} fill sizes={i === 0 ? '(max-width: 700px) 100vw, 66vw' : '33vw'} priority={i === 0} />
            </div>
          ))
        ) : (
          <div className="detail__photo detail__photo--0">
            <Placeholder label={areaName} />
          </div>
        )}
      </div>

      <div className="wrap detail__grid">
        <div className="detail__main">
          {provider.description && (
            <div className="prose">
              <RichText data={provider.description as Parameters<typeof RichText>[0]['data']} />
            </div>
          )}

          <section aria-labelledby="rooms-title">
            <h2 id="rooms-title" className="section-title">{d.rooms}</h2>
            <ul className="rooms">
              {rooms.map((r) => (
                <RoomRow key={r.id} r={r} locale={locale} selected={r.id === room?.id} link={`${query({ room: r.id })}#calendar`} />
              ))}
            </ul>
          </section>

          {room && (
            <section id="calendar" className="calendar" aria-labelledby="calendar-title">
              <h2 id="calendar-title" className="section-title">{d.calendarTitle}</h2>
              <p className="calendar__for">
                {d.calendarFor} <strong>{room.name}</strong>
              </p>
              <div className="calendar__nav">
                {month > firstMonth ? (
                  <Link href={`${query({ month: prevMonth(month) })}#calendar`} aria-label={d.prevMonth} className="calendar__step">‹</Link>
                ) : (
                  <span className="calendar__step" aria-hidden="true" />
                )}
                <h3 className="calendar__month">{monthLabel(month, locale)}</h3>
                {month < lastMonth ? (
                  <Link href={`${query({ month: nextMonth(month) })}#calendar`} aria-label={d.nextMonth} className="calendar__step">›</Link>
                ) : (
                  <span className="calendar__step" aria-hidden="true" />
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
              <p className="note">{d.priceNote}</p>
            </section>
          )}
        </div>

        <aside id="stay" className="stay" aria-labelledby="stay-title">
          <h2 id="stay-title" className="stay__title">{d.stayTitle}</h2>
          <form method="get" action={`${base}#stay`} className="stay__form">
            {room && <input type="hidden" name="room" value={room.id} />}
            <label>
              <span>{d.checkIn}</span>
              <input type="date" name="checkIn" min={today} max={lastDay} defaultValue={checkIn} required />
            </label>
            <label>
              <span>{d.checkOut}</span>
              <input type="date" name="checkOut" min={addDays(today, 1)} max={addDays(lastDay, 1)} defaultValue={checkOut} required />
            </label>
            <label>
              <span>{d.quantity}</span>
              <input type="number" name="qty" min={1} max={10} defaultValue={qty} inputMode="numeric" />
            </label>
            <button type="submit" className="button">{d.showPrice}</button>
          </form>
          {stay && !stay.ok && <p className="stay__error" role="alert">{d.stayError}</p>}
          {stay?.ok && (
            <div className="quotes" aria-live="polite">
              <p className="quotes__range">
                {dayLabel(stay.from, locale)} – {dayLabel(stay.to, locale)} · {d.nights(stayNights(stay.from, stay.to))}
              </p>
              <ul>
                {rooms.map((r) => {
                  const nights = stayQuotes[String(r.id)] ?? []
                  const min = nights.length ? Math.min(...nights.map((n) => n.available)) : 0
                  const ok = nights.length > 0 && min >= qty
                  const total = nights.reduce((s, n) => s + n.price, 0) * qty
                  return (
                    <li key={r.id} className={ok ? 'quote' : 'quote quote--no'}>
                      <span className="quote__name">{qty > 1 ? `${qty} × ${r.name}` : r.name}</span>
                      {ok ? (
                        <>
                          <strong className="quote__total">{formatVND(total, locale)}</strong>
                          <span className="quote__left">{d.available(min)}</span>
                        </>
                      ) : (
                        <span className="quote__left">{d.notAvailable}</span>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
          {typeof provider.depositPercent === 'number' && <p className="note">{d.deposit(provider.depositPercent)}</p>}
          <p className="note">{d.bookingSoon}</p>
        </aside>
      </div>

      {provider.amenities?.length ? (
        <section className="wrap amenities" aria-labelledby="amenities-title">
          <h2 id="amenities-title" className="section-title">{d.amenities}</h2>
          <ul>
            {provider.amenities.map((a) => (
              <li key={a}>{d.amenity[a] ?? a}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  )
}

const stayNights = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)

function RoomRow({ r, locale, selected, link }: { r: RoomType; locale: Locale; selected: boolean; link: string }) {
  const d = t(locale)
  const price = Math.max(0, r.weekdayPrice - (r.webDiscount ?? 0))
  return (
    <li className={selected ? 'room room--selected' : 'room'}>
      <div>
        <h3 className="room__name">
          <Link href={link} aria-current={selected ? 'true' : undefined}>{r.name}</Link>
        </h3>
        <p className="room__meta">
          <span>{d.guests(r.capacity)}</span>
          {r.bedType && <span>{r.bedType}</span>}
          {r.breakfastIncluded && <span>{d.breakfast}</span>}
        </p>
      </div>
      <p className="room__price">
        <span className="stay-row__from">{d.from}</span> <strong>{formatVND(price, locale)}</strong>
        <span className="stay-row__unit">{d.perNight}</span>
      </p>
    </li>
  )
}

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
  const days: string[] = []
  for (let day = first; day.startsWith(month); day = addDays(day, 1)) days.push(day)

  return (
    <div className="month" role="grid" aria-label={monthLabel(month, locale)}>
      <div className="month__row month__row--head" role="row">
        {d.weekdays.map((w) => (
          <span key={w} role="columnheader" className="month__wd">{w}</span>
        ))}
      </div>
      <div className="month__cells" role="rowgroup">
        {Array.from({ length: lead }, (_, i) => (
          <span key={`lead-${i}`} className="cell cell--blank" aria-hidden="true" />
        ))}
        {days.map((day) => {
          const n = byDay.get(day)
          const inStay = selFrom && selTo && day >= selFrom && day < selTo
          const dom = Number(day.slice(8))
          if (!n) {
            return (
              <span key={day} role="gridcell" className="cell cell--past" aria-disabled="true">
                <span className="cell__day">{dom}</span>
              </span>
            )
          }
          const label = `${dayLabel(day, locale)}: ${n.available > 0 ? `${formatVND(n.price, locale)}, ${d.roomsLeft(n.available)}` : d.soldOut}`
          const cls = ['cell', `cell--${n.available > 0 ? n.kind : 'none'}`, n.available > 0 && n.available <= 2 ? 'cell--few' : '', inStay ? 'cell--stay' : '']
            .filter(Boolean)
            .join(' ')
          return n.available > 0 ? (
            <Link key={day} role="gridcell" href={dayLink(day)} className={cls} aria-label={label}>
              <span className="cell__day">{dom}</span>
              <span className="cell__price">{formatShortVND(n.price, locale)}</span>
              <span className="cell__left">{d.roomsLeft(n.available)}</span>
            </Link>
          ) : (
            <span key={day} role="gridcell" className={cls} aria-label={label}>
              <span className="cell__day">{dom}</span>
              <span className="cell__left">{d.soldOut}</span>
            </span>
          )
        })}
      </div>
    </div>
  )
}

function Legend({ locale }: { locale: Locale }) {
  const l = t(locale).legend
  return (
    <ul className="legend">
      {(['weekday', 'weekend', 'holiday', 'override', 'none'] as const).map((k) => (
        <li key={k}>
          <span className={`legend__swatch cell--${k}`} aria-hidden="true" />
          {l[k]}
        </li>
      ))}
    </ul>
  )
}
