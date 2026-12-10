'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { bt } from '../bookingText'
import { cartPath, dayLabel, formatVND, type Locale } from '../i18n'
import { Button } from '../components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '../components/ui/sheet'
import { cartSheet, lineTotal, useCart, useCartSheet } from './store'

/**
 * Header cart link. A plain left click opens the quick-cart sheet; without JavaScript, with a
 * modifier key or on the cart page itself it is an ordinary link to the cart page.
 */
export function CartLink({ locale }: { locale: Locale }) {
  const c = bt(locale)
  const lines = useCart()
  const open = useCartSheet()
  const path = usePathname()
  const onCartPage = path === cartPath(locale)
  // Close the sheet when the page changes (Back button, links inside the sheet).
  useEffect(() => cartSheet.set(false), [path])
  const n = lines.length
  const total = lines.reduce((s, l) => s + lineTotal(l), 0)
  return (
    <Sheet open={open} onOpenChange={cartSheet.set}>
      <Link
        href={cartPath(locale)}
        className="whitespace-nowrap font-medium no-underline hover:underline"
        aria-label={c.openCart(n)}
        aria-haspopup={onCartPage ? undefined : 'dialog'}
        onClick={(e) => {
          if (onCartPage || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
          e.preventDefault()
          cartSheet.set(true, e.currentTarget)
        }}
      >
        {c.cart}
        {n > 0 && <span className="ml-1.5 inline-grid min-w-6 place-items-center rounded-full bg-highlight px-1.5 text-sm font-bold text-white">{n}</span>}
      </Link>
      <SheetContent
        closeLabel={c.close}
        className="text-foreground"
        onCloseAutoFocus={(e) => {
          const el = cartSheet.takeOpener()
          if (el) {
            e.preventDefault()
            el.focus()
          }
        }}
      >
        <SheetHeader className="border-b">
          <SheetTitle>{c.cartTitle}</SheetTitle>
          <SheetDescription>{n ? c.sheetDescription : c.cartEmpty}</SheetDescription>
        </SheetHeader>
        {n > 0 && (
          <ul className="grid gap-3 overflow-y-auto px-4">
            {lines.map((l) => (
              <li key={l.id} className="grid gap-0.5 rounded-md bg-card px-3 py-2.5">
                <span className="font-bold">{l.title}</span>
                <span className="text-sm text-muted-foreground">
                  {l.kind === 'room'
                    ? `${dayLabel(l.checkIn, locale)} – ${dayLabel(l.checkOut, locale)} · ${c.roomCount(l.quantity)}`
                    : `${l.trip === 'round_trip' && l.returnDay ? `${dayLabel(l.day, locale)} – ${dayLabel(l.returnDay, locale)}` : dayLabel(l.day, locale)}`}
                </span>
                <span className="font-extrabold text-primary">{formatVND(lineTotal(l), locale)}</span>
              </li>
            ))}
          </ul>
        )}
        <SheetFooter className="border-t">
          {n > 0 && (
            <p className="flex justify-between gap-4">
              <span>{c.total}</span>
              <strong className="text-lg font-extrabold text-primary">{formatVND(total, locale)}</strong>
            </p>
          )}
          {n > 0 && (
            <Button asChild size="lg">
              <Link href={cartPath(locale)} className="no-underline" onClick={() => cartSheet.set(false)}>
                {c.checkout}
              </Link>
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => cartSheet.set(false)}>
            {c.keepBrowsing}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
