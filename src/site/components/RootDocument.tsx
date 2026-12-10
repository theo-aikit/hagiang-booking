import { Be_Vietnam_Pro } from 'next/font/google'
import Link from 'next/link'
import React from 'react'
import { href, t, type Locale } from '../i18n'
import '../styles.css'

const font = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '700', '800'],
  display: 'swap',
  variable: '--font-sans',
})

/** Shared <html> for the vi root layout and the en root layout. */
export function RootDocument({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const d = t(locale)
  const other: Locale = locale === 'vi' ? 'en' : 'vi'
  return (
    <html lang={locale} className={font.variable}>
      <body>
        <a className="skip" href="#main">
          {locale === 'vi' ? 'Bỏ qua, tới nội dung' : 'Skip to content'}
        </a>
        <header className="site-header">
          <div className="wrap site-header__inner">
            <Link href={href(locale)} className="brand">
              <KarstMark />
              <span>{d.siteName}</span>
            </Link>
            <nav aria-label={locale === 'vi' ? 'Chính' : 'Main'} className="site-nav">
              <Link href={href(locale)}>{d.homestays}</Link>
              <a href={href(other)} hrefLang={other} lang={other} className="lang-switch">
                {d.switchLang}
              </a>
            </nav>
          </div>
        </header>
        <main id="main">{children}</main>
        <footer className="site-footer">
          <div className="wrap">
            <p>{d.footer}</p>
          </div>
        </footer>
      </body>
    </html>
  )
}

/** Three limestone peaks: the karst skyline of Đồng Văn. */
export function KarstMark({ className = 'brand__mark' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 24" aria-hidden="true" focusable="false">
      <path d="M0 24 L9 9 Q11 5 13 9 L17 15 L24 2 Q26 -1 28 2 L36 15 L39 11 Q41 8 43 11 L48 18 L48 24 Z" />
    </svg>
  )
}
