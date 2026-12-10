'use client'
import { useState } from 'react'
import type { DateRange } from 'react-day-picker'
import { enUS, vi } from 'react-day-picker/locale'
import { bt } from '../bookingText'
import { dayLabel, t, type Locale } from '../i18n'
import { Button } from './ui/button'
import { Calendar } from './ui/calendar'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog'
import { Input } from './ui/input'
import { Label } from './ui/label'

const TZ = 'Asia/Ho_Chi_Minh'
/** Noon in Vietnam, so the calendar day never shifts whatever the browser's time zone. */
const toDate = (day: string) => new Date(`${day}T12:00:00+07:00`)
const toDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d)
const nights = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86_400_000)

/**
 * Check-in / check-out picker for the stay form: a shadcn Calendar (range) in a Dialog,
 * writing YYYY-MM-DD (Vietnam time) into hidden checkIn/checkOut inputs.
 * Without JavaScript the native date inputs in <noscript> are used instead.
 */
export function StayDates({
  locale,
  today,
  lastNight,
  checkIn,
  checkOut,
}: {
  locale: Locale
  today: string
  /** Last night that can be booked (inventory window). */
  lastNight: string
  checkIn?: string
  checkOut?: string
}) {
  const c = bt(locale)
  const d = t(locale)
  const [range, setRange] = useState<{ from?: string; to?: string }>({ from: checkIn, to: checkOut })
  const [draft, setDraft] = useState<DateRange | undefined>()
  const [open, setOpen] = useState(false)
  const complete = Boolean(range.from && range.to && range.to > range.from)

  const onOpen = (o: boolean) => {
    if (o) setDraft(range.from ? { from: toDate(range.from), to: range.to ? toDate(range.to) : undefined } : undefined)
    setOpen(o)
  }
  const draftFrom = draft?.from ? toDay(draft.from) : undefined
  const draftTo = draft?.to ? toDay(draft.to) : undefined
  const draftOk = Boolean(draftFrom && draftTo && draftTo > draftFrom)

  return (
    <>
      <noscript>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="checkIn">{d.checkIn}</Label>
            <Input id="checkIn" className="px-2" type="date" name="checkIn" min={today} max={lastNight} defaultValue={checkIn} required />
          </div>
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="checkOut">{d.checkOut}</Label>
            <Input id="checkOut" className="px-2" type="date" name="checkOut" defaultValue={checkOut} required />
          </div>
        </div>
      </noscript>
      {complete && (
        <>
          <input type="hidden" name="checkIn" value={range.from} />
          <input type="hidden" name="checkOut" value={range.to} />
        </>
      )}
      <Dialog open={open} onOpenChange={onOpen}>
        <DialogTrigger asChild>
          <button
            type="button"
            className="grid w-full grid-cols-2 overflow-hidden rounded-md border border-input bg-card text-left shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring"
            aria-label={complete ? `${c.pickDates}: ${dayLabel(range.from!, locale)} – ${dayLabel(range.to!, locale)}` : c.pickDates}
          >
            <span className="grid gap-0.5 border-r px-3 py-2">
              <span className="text-sm font-bold">{d.checkIn}</span>
              <span className={complete ? '' : 'text-muted-foreground'}>{complete ? dayLabel(range.from!, locale) : c.pickDates}</span>
            </span>
            <span className="grid gap-0.5 px-3 py-2">
              <span className="text-sm font-bold">{d.checkOut}</span>
              <span className={complete ? '' : 'text-muted-foreground'}>{complete ? dayLabel(range.to!, locale) : '—'}</span>
            </span>
          </button>
        </DialogTrigger>
        <DialogContent closeLabel={c.close} className="w-auto p-4 sm:max-w-fit sm:p-6">
          <DialogHeader>
            <DialogTitle>{c.pickDatesTitle}</DialogTitle>
            <DialogDescription>{c.pickDatesHint}</DialogDescription>
          </DialogHeader>
          <Calendar
            mode="range"
            timeZone={TZ}
            locale={locale === 'vi' ? vi : enUS}
            selected={draft}
            onSelect={setDraft}
            defaultMonth={draft?.from ?? toDate(today)}
            startMonth={toDate(today)}
            endMonth={toDate(lastNight)}
            disabled={[{ before: toDate(today) }, { after: toDate(lastNight) }]}
            excludeDisabled
            min={1}
            className="mx-auto rounded-md border"
          />
          <p className="text-sm" aria-live="polite">
            {draftFrom && draftTo && draftOk
              ? `${dayLabel(draftFrom, locale)} – ${dayLabel(draftTo, locale)} · ${c.nightsPicked(nights(draftFrom, draftTo))}`
              : draftFrom
                ? `${dayLabel(draftFrom, locale)} – …`
                : c.noDates}
          </p>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">{c.cancelPick}</Button>
            </DialogClose>
            <Button
              type="button"
              disabled={!draftOk}
              onClick={() => {
                setRange({ from: draftFrom, to: draftTo })
                setOpen(false)
              }}
            >
              {c.done}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
