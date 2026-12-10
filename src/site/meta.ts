import type { Metadata } from 'next'
import { href, t, type Locale } from './i18n'

// Vercel sets VERCEL_PROJECT_PRODUCTION_URL; set NEXT_PUBLIC_SITE_URL once the real domain is live.
export const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')
).replace(/\/$/, '')

/** Absolute URL for a site path (sitemap, JSON-LD). */
export const absolute = (path: string): string => (/^https?:\/\//.test(path) ? path : `${siteUrl}${path.startsWith('/') ? '' : '/'}${path}`)

/**
 * Only the production deployment may be indexed. Vercel previews (VERCEL_ENV=preview/development)
 * answer robots.txt with "Disallow: /" and every page with noindex. Off Vercel (local) pages are indexable.
 */
export const indexable = (): boolean => !process.env.VERCEL_ENV || process.env.VERCEL_ENV === 'production'

export const OG_IMAGE = { url: '/og.png', width: 1200, height: 630 }

export const siteMetadata = (locale: Locale): Metadata => ({
  metadataBase: new URL(siteUrl),
  title: { default: t(locale).siteName, template: `%s · ${t(locale).siteName}` },
  description: t(locale).tagline,
  applicationName: t(locale).siteName,
  robots: indexable() ? undefined : { index: false, follow: false },
  openGraph: {
    type: 'website',
    siteName: t(locale).siteName,
    locale: locale === 'vi' ? 'vi_VN' : 'en_US',
    alternateLocale: locale === 'vi' ? 'en_US' : 'vi_VN',
    images: [{ ...OG_IMAGE, alt: t(locale).siteName }],
  },
  twitter: { card: 'summary_large_image' },
})

/** Canonical plus vi/en alternates for a path given without the locale prefix. */
export const alternates = (locale: Locale, path: string): Metadata['alternates'] => ({
  canonical: href(locale, path),
  languages: { vi: href('vi', path), en: href('en', path), 'x-default': href('vi', path) },
})

/** Canonical plus alternates when the two languages use different paths (translated segments). */
export const pairAlternates = (locale: Locale, vi: string, en: string): Metadata['alternates'] => ({
  canonical: locale === 'vi' ? vi : en,
  languages: { vi, en, 'x-default': vi },
})

/**
 * Open Graph for one page. Next replaces (not merges) the openGraph object of the layout, so the
 * site-wide fields are repeated here. `image` is a media URL; without one the site image is used.
 */
export const pageOpenGraph = (
  locale: Locale,
  o: { title: string; description?: string | null; url: string; image?: { url?: string | null; alt?: string | null; width?: number | null; height?: number | null }; type?: 'website' | 'article'; modifiedTime?: string },
): Metadata['openGraph'] => ({
  ...(o.type === 'article' ? { type: 'article' as const, modifiedTime: o.modifiedTime } : { type: 'website' as const }),
  siteName: t(locale).siteName,
  locale: locale === 'vi' ? 'vi_VN' : 'en_US',
  alternateLocale: locale === 'vi' ? 'en_US' : 'vi_VN',
  title: o.title,
  description: o.description ?? undefined,
  url: o.url,
  images: o.image?.url
    ? [{ url: o.image.url, alt: o.image.alt ?? o.title, width: o.image.width ?? undefined, height: o.image.height ?? undefined }]
    : [{ ...OG_IMAGE, alt: t(locale).siteName }],
})

/** Pages built from demo data ("[Mẫu]") are not indexed. */
export const demoRobots = (isDemo?: boolean | null): Metadata['robots'] => (isDemo ? { index: false, follow: true } : undefined)

export const firstParam = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v)
