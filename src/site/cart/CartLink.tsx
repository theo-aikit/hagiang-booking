'use client'
import Link from 'next/link'
import { bt } from '../bookingText'
import { cartPath, type Locale } from '../i18n'
import { useCart } from './store'

export function CartLink({ locale }: { locale: Locale }) {
  const n = useCart().length
  const label = bt(locale).cart
  return (
    <Link href={cartPath(locale)} className="whitespace-nowrap font-medium no-underline hover:underline" aria-label={n ? `${label} (${n})` : label}>
      {label}
      {n > 0 && <span className="ml-1.5 inline-grid min-w-6 place-items-center rounded-full bg-highlight px-1.5 text-sm font-bold text-white">{n}</span>}
    </Link>
  )
}
