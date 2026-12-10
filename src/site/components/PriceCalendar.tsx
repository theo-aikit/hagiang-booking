import Link from 'next/link'
import { addDays } from '@/lib/days'
import { shownUnits, type NightQuote } from '@/lib/pricing'
import { dayLabel, formatShortVND, formatVND, monthLabel, t, type Locale } from '../i18n'
import { cn } from '../utils'
import { Card } from './ui/card'

const calStep = 'grid size-11 place-items-center rounded-full text-2xl text-primary no-underline hover:bg-muted'

/** Month price calendar with prev/next links; used for room types and bus cabins. */
export function CalendarCard({
  locale,
  title,
  subject,
  month,
  prevHref,
  nextHref,
  nights,
  selFrom,
  selTo,
  dayLink,
  note,
  legend,
  id = 'calendar',
}: {
  locale: Locale
  title: string
  subject: string
  month: string
  prevHref?: string
  nextHref?: string
  nights: NightQuote[]
  selFrom?: string
  selTo?: string
  dayLink: (day: string) => string
  note?: string
  legend?: Tone[]
  id?: string
}) {
  const d = t(locale)
  return (
    <Card id={id} role="region" className="gap-0 px-3 py-4 sm:p-5" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="mb-1 text-2xl font-extrabold tracking-tight">{title}</h2>
      <p className="mb-4 text-muted-foreground">
        {d.calendarFor} <strong className="text-foreground">{subject}</strong>
      </p>
      <div className="mb-3 flex items-center justify-between">
        {prevHref ? (
          <Link href={prevHref} aria-label={d.prevMonth} className={calStep}>‹</Link>
        ) : (
          <span className="size-11" aria-hidden="true" />
        )}
        <h3 className="text-xl font-extrabold">{monthLabel(month, locale)}</h3>
        {nextHref ? (
          <Link href={nextHref} aria-label={d.nextMonth} className={calStep}>›</Link>
        ) : (
          <span className="size-11" aria-hidden="true" />
        )}
      </div>
      <MonthGrid locale={locale} month={month} nights={nights} selFrom={selFrom} selTo={selTo} dayLink={dayLink} />
      <Legend locale={locale} kinds={legend} />
      {note && <p className="mt-3 max-w-[65ch] text-sm text-muted-foreground">{note}</p>}
    </Card>
  )
}

/** Cell look per price tier: the darker the indigo, the higher the price. */
const CELL_TONE = {
  busNone: 'hatched border-stone-2 text-muted-foreground',
  busDay: 'bg-card border-stone-2 text-foreground',
  weekday: 'bg-card border-stone-2 text-foreground',
  weekend: 'bg-indigo-tint border-indigo-tint text-foreground',
  holiday: 'bg-primary border-primary text-primary-foreground',
  override: 'bg-card border-2 border-primary text-foreground',
  none: 'hatched border-stone-2 text-muted-foreground',
} as const

export function MonthGrid({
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

export type Tone = keyof typeof CELL_TONE

export function Legend({ locale, kinds = ['weekday', 'weekend', 'holiday', 'override', 'none'] }: { locale: Locale; kinds?: Tone[] }) {
  const l = t(locale).legend
  return (
    <ul className="mt-4 mb-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
      {kinds.map((k) => (
        <li key={k} className="flex items-center gap-1.5">
          <span className={cn('inline-block size-[18px] rounded border', CELL_TONE[k])} aria-hidden="true" />
          {l[k]}
        </li>
      ))}
    </ul>
  )
}
