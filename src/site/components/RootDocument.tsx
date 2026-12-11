import { Be_Vietnam_Pro } from 'next/font/google'
import Link from 'next/link'
import React from 'react'
import { bt } from '../bookingText'
import { CartLink } from '../cart/CartLink'
import { busPath, guidePath, href, lookupPath, privacyPath, t, type Locale } from '../i18n'
import { gt } from '../guideText'
import { cn } from '../utils'
import { LangSwitch } from './LangSwitch'
import '../globals.css'

const font = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '700', '800'],
  display: 'swap',
  variable: '--font-be-vietnam',
})

/** Shared <html> for the vi root layout and the en root layout. */
export function RootDocument({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const d = t(locale)
  const other: Locale = locale === 'vi' ? 'en' : 'vi'
  return (
    <html lang={locale} className={font.variable}>
      <body className="min-h-screen leading-relaxed">
        <a className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-10 focus:rounded-md focus:bg-card focus:px-4 focus:py-2" href="#main">
          {locale === 'vi' ? 'Bỏ qua, tới nội dung' : 'Skip to content'}
        </a>
        <header className="bg-primary text-primary-foreground">
          <div className="wrap flex min-h-16 items-center justify-between gap-4">
            <Link href={href(locale)} className="inline-flex items-center gap-2.5 text-xl font-extrabold tracking-tight no-underline">
              <KarstMark className="h-5 w-10 fill-stone" />
              <span className="whitespace-nowrap max-[400px]:sr-only">{d.siteName}</span>
            </Link>
            <nav aria-label={locale === 'vi' ? 'Chính' : 'Main'} className="flex items-center gap-3 sm:gap-5">
              <Link href={href(locale)} className="hidden font-medium no-underline hover:underline sm:inline">
                {d.homestays}
              </Link>
              <Link href={busPath(locale)} className="hidden font-medium no-underline hover:underline sm:inline">
                {d.buses}
              </Link>
              <Link href={guidePath(locale)} className="hidden font-medium no-underline hover:underline sm:inline">
                {gt(locale).guides}
              </Link>
              <Link href={lookupPath(locale)} className="hidden font-medium no-underline hover:underline md:inline">
                {bt(locale).lookupTitle}
              </Link>
              <CartLink locale={locale} />
              <LangSwitch to={other} label={d.switchLang} />
            </nav>
          </div>
        </header>
        <main id="main">{children}</main>
        <footer className="bg-ink py-8 text-sm text-stone">
          <div className="wrap grid gap-3">
            <nav aria-label={locale === 'vi' ? 'Chân trang' : 'Footer'}>
              <ul className="flex flex-wrap gap-x-5 gap-y-1">
                <li><Link href={href(locale)} className="text-stone">{d.homestays}</Link></li>
                <li><Link href={busPath(locale)} className="text-stone">{d.buses}</Link></li>
                <li><Link href={guidePath(locale)} className="text-stone">{gt(locale).guides}</Link></li>
                <li><Link href={lookupPath(locale)} className="text-stone">{bt(locale).lookupTitle}</Link></li>
                <li><Link href={privacyPath(locale)} className="text-stone">{locale === 'vi' ? 'Quyền riêng tư' : 'Privacy'}</Link></li>
              </ul>
            </nav>
            <p>{d.footer}</p>
          </div>
        </footer>
      </body>
    </html>
  )
}

/** Three limestone peaks: the karst skyline of Đồng Văn. */
export function KarstMark({ className }: { className?: string }) {
  return (
    <svg className={cn('shrink-0', className)} viewBox="0 0 48 24" aria-hidden="true" focusable="false">
      <path d="M0 24 L9 9 Q11 5 13 9 L17 15 L24 2 Q26 -1 28 2 L36 15 L39 11 Q41 8 43 11 L48 18 L48 24 Z" />
    </svg>
  )
}
