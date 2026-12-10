import type { Metadata } from 'next'
import { href, t, type Locale } from './i18n'

// Vercel sets VERCEL_PROJECT_PRODUCTION_URL; set NEXT_PUBLIC_SITE_URL once the real domain is live.
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')

export const siteMetadata = (locale: Locale): Metadata => ({
  metadataBase: new URL(siteUrl),
  title: { default: t(locale).siteName, template: `%s · ${t(locale).siteName}` },
  description: t(locale).tagline,
})

/** Canonical plus vi/en alternates for a path given without the locale prefix. */
export const alternates = (locale: Locale, path: string): Metadata['alternates'] => ({
  canonical: href(locale, path),
  languages: { vi: href('vi', path), en: href('en', path), 'x-default': href('vi', path) },
})

export const firstParam = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v)
