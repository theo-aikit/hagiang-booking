import type { Metadata } from 'next'
import { bt } from '../bookingText'
import type { Locale } from '../i18n'
import { CartView } from '../cart/CartView'
import { LookupView } from '../cart/LookupView'

// Personal pages: never indexed.
export const cartMetadata = (locale: Locale): Metadata => ({ title: bt(locale).cartTitle, robots: { index: false, follow: false } })
export const lookupMetadata = (locale: Locale): Metadata => ({ title: bt(locale).lookupTitle, robots: { index: false, follow: false } })

export function CartPage({ locale }: { locale: Locale }) {
  return (
    <article className="wrap py-10">
      <h1 id="cart-title" tabIndex={-1} className="mb-6 text-3xl font-extrabold tracking-tight outline-none">{bt(locale).cartTitle}</h1>
      <CartView locale={locale} />
    </article>
  )
}

export function LookupPage({ locale, code }: { locale: Locale; code?: string }) {
  const c = bt(locale)
  return (
    <article className="wrap py-10">
      <h1 className="mb-2 text-3xl font-extrabold tracking-tight">{c.lookupTitle}</h1>
      <p className="mb-6 text-muted-foreground">{c.lookupIntro}</p>
      <LookupView locale={locale} initialCode={code} />
    </article>
  )
}
