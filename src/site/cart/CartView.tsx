'use client'
import Link from 'next/link'
import { useState } from 'react'
import { bt } from '../bookingText'
import { busPath, dayLabel, formatVND, href, kindLabel, lookupPath, privacyPath, type Locale } from '../i18n'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Label } from '../components/ui/label'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select'
import { cn } from '../utils'
import { Turnstile } from './Turnstile'
import { cabinsFor, cart, lineDepositGuide, lineTotal, useCart, type CartLine } from './store'

/** Radix Select items cannot have an empty value. */
const NO_PICKUP = '__none__'
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY

type Sent = { code: string; total: number; depositTotal: number }
type Failure = { error: string; line?: number }

const selectCls =
  'border-input h-11 w-full rounded-md border bg-card px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring'

/** Cart, contact form and thank-you screen. The request body carries no prices. */
export function CartView({ locale }: { locale: Locale }) {
  const c = bt(locale)
  const lines = useCart()
  const [sent, setSent] = useState<Sent | null>(null)
  const [fail, setFail] = useState<Failure | null>(null)
  const [busy, setBusy] = useState(false)
  

  if (sent) return <Thanks locale={locale} sent={sent} />

  if (!lines.length)
    return (
      <div className="grid gap-4">
        <p>{c.cartEmpty}</p>
        <p className="flex flex-wrap gap-3">
          <Button asChild variant="outline"><Link href={href(locale)} className="no-underline">{c.browseHomestays}</Link></Button>
          <Button asChild variant="outline"><Link href={busPath(locale)} className="no-underline">{c.browseBuses}</Link></Button>
        </p>
      </div>
    )

  const groups = new Map<number, { name: string; lines: CartLine[] }>()
  for (const l of lines) {
    if (!groups.has(l.providerId)) groups.set(l.providerId, { name: l.providerName, lines: [] })
    groups.get(l.providerId)!.lines.push(l)
  }
  const total = lines.reduce((s, l) => s + lineTotal(l), 0)
  const deposit = lines.reduce((s, l) => s + lineDepositGuide(l), 0)

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true)
    setFail(null)
    const body = {
      locale,
      name: f.get('name'),
      phone: f.get('phone'),
      zalo: f.get('zalo') || undefined,
      email: f.get('email') || undefined,
      adults: Number(f.get('adults')),
      children: Number(f.get('children') || 0),
      note: f.get('note') || undefined,
      consent: f.get('consent') === 'on',
      turnstileToken: f.get('cf-turnstile-response') || undefined,
      lines: lines.map((l) =>
        l.kind === 'room'
          ? { kind: 'room', roomTypeId: l.roomTypeId, checkIn: l.checkIn, checkOut: l.checkOut, quantity: l.quantity }
          : { kind: 'bus', routeId: l.routeId, cabinKind: l.cabinKind, trip: l.trip, direction: l.direction, day: l.day, returnDay: l.returnDay, persons: l.persons, pickupPoint: l.pickupPoint || undefined },
      ),
    }
    try {
      const res = await fetch('/api/book', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json().catch(() => ({ error: 'server_error' }))
      if (res.ok && data.code) {
        cart.clear()
        setSent(data)
        window.scrollTo({ top: 0 })
      } else {
        setFail({ error: data.error ?? 'server_error', line: typeof data.line === 'number' ? data.line : undefined })
        window.turnstile?.reset()
      }
    } catch {
      setFail({ error: 'network' })
    } finally {
      setBusy(false)
    }
  }

  const lineError = (i: number) => (fail?.line === i ? (c.errors[fail.error] ?? c.errors.invalid_line) : undefined)
  const formError = fail && fail.line === undefined ? (c.errors[fail.error] ?? c.errors.server_error) : undefined

  return (
    <div className="grid items-start gap-8 min-[860px]:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="grid min-w-0 gap-6">
        {[...groups.entries()].map(([pid, g]) => (
          <section key={pid} aria-label={g.name} className="grid gap-3">
            <h2 className="text-lg font-extrabold">{g.name}</h2>
            <ul className="grid gap-3">
              {g.lines.map((l) => (
                <CartRow key={l.id} l={l} locale={locale} error={lineError(lines.indexOf(l))} />
              ))}
            </ul>
            {(g.lines[0].depositPercent ?? 0) > 0 && (
              <p className="text-sm text-muted-foreground">
                {c.depositFor(g.name)}: <strong className="text-foreground">{formatVND(g.lines.reduce((s, l) => s + lineDepositGuide(l), 0), locale)}</strong> ({g.lines[0].depositPercent}%)
              </p>
            )}
          </section>
        ))}
        <dl className="grid gap-1 border-t pt-4">
          <div className="flex justify-between gap-4"><dt>{c.total}</dt><dd className="text-xl font-extrabold text-primary">{formatVND(total, locale)}</dd></div>
          <div className="flex justify-between gap-4 text-sm"><dt>{c.depositTotal}</dt><dd className="font-bold">{formatVND(deposit, locale)}</dd></div>
        </dl>
        <p className="text-sm text-muted-foreground">{c.priceNote}</p>
      </div>

      <Card className="gap-0 border-t-[6px] border-t-primary px-4 py-5 sm:p-5">
        <h2 className="mb-4 text-xl font-extrabold">{c.guestTitle}</h2>
        <form onSubmit={submit} className="grid gap-3">
          <Field id="name" label={c.name}><Input id="name" name="name" required maxLength={100} autoComplete="name" /></Field>
          <Field id="phone" label={c.phone} hint={c.phoneHint}><Input id="phone" name="phone" type="tel" required maxLength={40} autoComplete="tel" inputMode="tel" /></Field>
          <Field id="zalo" label={c.zalo}><Input id="zalo" name="zalo" maxLength={40} /></Field>
          <Field id="email" label={c.email}><Input id="email" name="email" type="email" maxLength={254} autoComplete="email" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="adults" label={c.adults}><Input id="adults" name="adults" type="number" min={1} max={30} defaultValue={2} required /></Field>
            <Field id="children" label={c.children}><Input id="children" name="children" type="number" min={0} max={20} defaultValue={0} /></Field>
          </div>
          <Field id="note" label={c.note}>
            <textarea id="note" name="note" maxLength={1000} rows={3} className={cn(selectCls, 'h-auto py-2')} />
          </Field>
          <label className="flex items-start gap-2.5 text-sm">
            <input type="checkbox" name="consent" required className="mt-1 size-4 shrink-0 accent-primary" />
            <span>
              {c.consent}{' '}
              <Link href={privacyPath(locale)} target="_blank" className="underline">
                {c.privacyLink}
              </Link>
              .
            </span>
          </label>
          {TURNSTILE_SITE_KEY && <Turnstile siteKey={TURNSTILE_SITE_KEY} locale={locale} action="book" />}
          {formError && <p role="alert" className="font-bold text-highlight">{formError}</p>}
          {fail?.line !== undefined && <p className="font-bold text-highlight">{c.lineErrorSummary}</p>}
          <Button type="submit" disabled={busy} size="lg">{busy ? c.sending : c.submit}</Button>
          <p className="text-sm text-muted-foreground">{c.noPayNow}</p>
        </form>
      </Card>
    </div>
  )
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
    </div>
  )
}

function CartRow({ l, locale, error }: { l: CartLine; locale: Locale; error?: string }) {
  const c = bt(locale)
  const dates =
    l.kind === 'room'
      ? `${dayLabel(l.checkIn, locale)} – ${dayLabel(l.checkOut, locale)}`
      : l.trip === 'round_trip' && l.returnDay
        ? `${c.roundTrip}: ${dayLabel(l.day, locale)} – ${dayLabel(l.returnDay, locale)}`
        : `${c.oneWay}: ${dayLabel(l.day, locale)}`
  return (
    <li className={cn('grid gap-3 rounded-md border-l-4 border-transparent bg-card px-4 py-3.5', error && 'border-highlight')}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <p className="font-bold"><Link href={l.href} className="text-foreground">{l.title}</Link></p>
          <p className="text-sm text-muted-foreground">
            {dates}
            {l.kind === 'bus' && ` · ${kindLabel(locale, l.cabinKind)} · ${c.cabinsFor(cabinsFor(l.persons, l.personsPerCabin))}`}
          </p>
        </div>
        <strong className="text-lg font-extrabold text-primary">{formatVND(lineTotal(l), locale)}</strong>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        {l.kind === 'room' ? (
          <div className="grid w-24 gap-1">
            <Label htmlFor={`q-${l.id}`}>{c.rooms}</Label>
            <Input id={`q-${l.id}`} type="number" min={1} max={5} value={l.quantity} onChange={(e) => cart.update(l.id, { quantity: clamp(e.target.valueAsNumber, 1, 5) })} />
          </div>
        ) : (
          <>
            <div className="grid w-24 gap-1">
              <Label htmlFor={`p-${l.id}`}>{c.persons}</Label>
              <Input id={`p-${l.id}`} type="number" min={1} max={20} value={l.persons} onChange={(e) => cart.update(l.id, { persons: clamp(e.target.valueAsNumber, 1, 20) })} />
            </div>
            {l.pickupPoints.length > 0 && (
              <div className="grid min-w-0 flex-1 basis-48 gap-1">
                <Label htmlFor={`pp-${l.id}`}>{c.pickup}</Label>
                <Select value={l.pickupPoint && l.pickupPoints.includes(l.pickupPoint) ? l.pickupPoint : NO_PICKUP} onValueChange={(v) => cart.update(l.id, { pickupPoint: v === NO_PICKUP ? undefined : v })}>
                  <SelectTrigger id={`pp-${l.id}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_PICKUP}>{c.pickupNone}</SelectItem>
                    {l.pickupPoints.map((p) => (
                      <SelectItem key={p} value={p}>
                        {p}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </>
        )}
        <Dialog>
          <DialogTrigger asChild>
            <Button type="button" variant="outline" size="sm" className="ml-auto" aria-label={`${c.remove}: ${l.title}`}>
              {c.remove}
            </Button>
          </DialogTrigger>
          <DialogContent closeLabel={c.close}>
            <DialogHeader>
              <DialogTitle>{c.removeTitle}</DialogTitle>
              <DialogDescription>{c.removeBody(l.title)}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">{c.cancel}</Button>
              </DialogClose>
              <Button
                type="button"
                onClick={() => {
                  cart.remove(l.id)
                  // The row and its trigger are gone: put focus on the page heading instead of <body>.
                  requestAnimationFrame(() => document.getElementById('cart-title')?.focus())
                }}
              >
                {c.remove}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      {error && <p role="alert" className="text-sm font-bold text-highlight">{error}</p>}
    </li>
  )
}

const clamp = (n: number, lo: number, hi: number) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : lo)

function Thanks({ locale, sent }: { locale: Locale; sent: Sent }) {
  const c = bt(locale)
  return (
    <section aria-labelledby="thanks-title" className="grid max-w-2xl gap-5" role="status">
      <h2 id="thanks-title" className="text-2xl font-extrabold">{c.thanksTitle}</h2>
      <Card className="gap-1 border-t-[6px] border-t-highlight px-5 py-5">
        <p className="text-sm">{c.yourCode}</p>
        <p className="font-mono text-3xl font-extrabold tracking-wider text-primary sm:text-4xl">{sent.code}</p>
        <p className="mt-2 text-sm text-muted-foreground">{c.saveCode}</p>
      </Card>
      <dl className="grid gap-1">
        <div className="flex justify-between gap-4"><dt>{c.total}</dt><dd className="font-extrabold">{formatVND(sent.total, locale)}</dd></div>
        <div className="flex justify-between gap-4 text-sm"><dt>{c.depositTotal}</dt><dd className="font-bold">{formatVND(sent.depositTotal, locale)}</dd></div>
      </dl>
      <ol className="grid list-decimal gap-2 pl-5">
        {c.nextSteps.map((s) => <li key={s}>{s}</li>)}
      </ol>
      <p>
        <Button asChild><Link href={`${lookupPath(locale)}?code=${encodeURIComponent(sent.code)}`} className="no-underline">{c.lookupCta}</Link></Button>
      </p>
    </section>
  )
}
