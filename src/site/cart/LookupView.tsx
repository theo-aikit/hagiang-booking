'use client'
import { useState } from 'react'
import type { PublicBooking } from '@/lib/lookup'
import { bt } from '../bookingText'
import { dayLabel, formatVND, kindLabel, type Locale } from '../i18n'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Label } from '../components/ui/label'

const VN_TIME = (iso: string, locale: Locale) =>
  new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-GB', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))

/** Code + phone form (POST, so the phone stays out of URLs) and the guest's own booking. */
export function LookupView({ locale, initialCode }: { locale: Locale; initialCode?: string }) {
  const c = bt(locale)
  const [booking, setBooking] = useState<PublicBooking | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/booking/lookup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: f.get('code'), phone: f.get('phone') }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.booking) setBooking(data.booking)
      else {
        setBooking(null)
        setError(res.status === 404 ? c.notFound : (c.errors[data.error] ?? c.errors.server_error))
      }
    } catch {
      setError(c.errors.network)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-8">
      <form onSubmit={submit} className="grid max-w-xl gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div className="grid gap-1.5">
          <Label htmlFor="code">{c.code}</Label>
          <Input id="code" name="code" required defaultValue={initialCode} placeholder="HG-CB-XXXXXX" maxLength={20} autoCapitalize="characters" spellCheck={false} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="phone">{c.phone}</Label>
          <Input id="phone" name="phone" type="tel" required maxLength={40} autoComplete="tel" />
        </div>
        <Button type="submit" disabled={busy}>{c.find}</Button>
        {error && <p role="alert" className="font-bold text-highlight sm:col-span-3">{error}</p>}
      </form>
      {booking && <BookingCard booking={booking} locale={locale} />}
    </div>
  )
}

function BookingCard({ booking: b, locale }: { booking: PublicBooking; locale: Locale }) {
  const c = bt(locale)
  return (
    <section aria-labelledby="booking-title" className="grid gap-6" aria-live="polite">
      <div>
        <h2 id="booking-title" className="font-mono text-2xl font-extrabold tracking-wider">{b.code}</h2>
        <p className="mt-1 text-lg font-bold text-primary">{c.status[b.status] ?? b.status}</p>
        {b.holdExpiresAt && ['requested', 'confirmed_by_staff', 'deposit_pending'].includes(b.status) && (
          <p className="text-sm text-muted-foreground">{c.holdUntil(VN_TIME(b.holdExpiresAt, locale))}</p>
        )}
      </div>
      <ul className="grid gap-3">
        {b.lines.map((l, i) => (
          <li key={i} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 rounded-md bg-card px-4 py-3.5">
            <div className="min-w-0">
              <p className="font-bold">{l.label}</p>
              <p className="text-sm text-muted-foreground">
                {l.kind === 'room'
                  ? `${dayLabel(l.startDay, locale)} – ${l.endDay ? dayLabel(l.endDay, locale) : ''} · ${c.roomCount(l.quantity)}`
                  : `${l.fareType === 'round_trip' && l.endDay ? `${c.roundTrip}: ${dayLabel(l.startDay, locale)} – ${dayLabel(l.endDay, locale)}` : `${c.oneWay}: ${dayLabel(l.startDay, locale)}`} · ${l.cabinKind ? kindLabel(locale, l.cabinKind) : ''} · ${c.cabinsFor(l.quantity)}`}
                {l.pickupPoint && <span className="block">{c.pickup}: {l.pickupPoint}</span>}
              </p>
            </div>
            <strong className="font-extrabold">{formatVND(l.subtotal, locale)}</strong>
          </li>
        ))}
      </ul>
      <dl className="grid max-w-md gap-1">
        <div className="flex justify-between gap-4"><dt>{c.total}</dt><dd className="font-extrabold">{formatVND(b.total, locale)}</dd></div>
        <div className="flex justify-between gap-4 text-sm"><dt>{c.depositTotal}</dt><dd className="font-bold">{formatVND(b.depositTotal, locale)}</dd></div>
      </dl>
      {b.deposits && b.deposits.length > 0 && (
        <section aria-labelledby="pay-title" className="grid gap-4">
          <h3 id="pay-title" className="text-xl font-extrabold">{c.payTitle}</h3>
          <p>{c.payIntro}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {b.deposits.map((d) => (
              <Card key={d.provider} className="gap-3 px-4 py-4">
                <h4 className="font-bold">{d.provider}</h4>
                {d.pending ? (
                  <>
                    <p className="text-sm">{c.bankPending}</p>
                    <p className="text-sm">{c.amount}: <strong>{formatVND(d.amount, locale)}</strong></p>
                  </>
                ) : (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element -- inline SVG data URL, nothing to optimise */}
                    <img src={d.qr} alt={c.qrAlt(d.provider)} width={220} height={220} className="mx-auto size-[220px] rounded-md bg-white" />
                    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
                      <dt className="text-muted-foreground">{c.bank}</dt><dd>{d.bankName}</dd>
                      <dt className="text-muted-foreground">{c.account}</dt><dd className="font-mono">{d.accountNumber}</dd>
                      <dt className="text-muted-foreground">{c.accountName}</dt><dd>{d.accountName}</dd>
                      <dt className="text-muted-foreground">{c.amount}</dt><dd className="font-bold">{formatVND(d.amount, locale)}</dd>
                      <dt className="text-muted-foreground">{c.transferNote}</dt><dd className="font-mono">{d.note}</dd>
                    </dl>
                  </>
                )}
              </Card>
            ))}
          </div>
        </section>
      )}
    </section>
  )
}
