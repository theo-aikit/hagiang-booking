'use client'
import Link from 'next/link'
import { useState } from 'react'
import { bt } from '../bookingText'
import { cartPath, type Locale } from '../i18n'
import { Button } from '../components/ui/button'
import { cart, cartSheet, type BusCartLine, type RoomCartLine } from './store'

/** Adds one priced line to the cart and offers a link to it. */
export function AddToCart({ locale, line }: { locale: Locale; line: Omit<RoomCartLine, 'id'> | Omit<BusCartLine, 'id'> }) {
  const c = bt(locale)
  const [state, setState] = useState<'idle' | 'added' | 'full'>('idle')
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
      <Button type="button" size="sm" onClick={(e) => {
          const ok = cart.add(line)
          setState(ok ? 'added' : 'full')
          if (ok) cartSheet.set(true, e.currentTarget)
        }}>
        {c.add}
      </Button>
      <span role="status" className="text-sm">
        {state === 'added' && (
          <>
            {c.added} · <Link href={cartPath(locale)}>{c.viewCart}</Link>
          </>
        )}
        {state === 'full' && <span className="font-bold text-highlight">{c.cartFull}</span>}
      </span>
    </div>
  )
}
