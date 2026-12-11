import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

const isDev = process.env.NODE_ENV !== 'production'
const TURNSTILE = 'https://challenges.cloudflare.com'
const originOf = (url?: string) => {
  try {
    return url ? new URL(url).origin : ''
  } catch {
    return ''
  }
}
// Media on R2 is served from its public URL; without R2 it comes from /api/media/file on this site.
const mediaOrigin = originOf(process.env.R2_PUBLIC_URL)
// Vercel's toolbar and comments on Preview deployments only.
const vercelLive = process.env.VERCEL_ENV === 'preview' ? ' https://vercel.live' : ''

/**
 * Content Security Policy (issue #9). Static, so pages stay statically renderable: Next's inline
 * bootstrap scripts need 'unsafe-inline' (a nonce would force every page to render per request).
 * What it still blocks: scripts, frames, form posts and connections to any other origin, plugins,
 * <base> hijacking, and framing of the site by other origins. Turnstile is the only third party.
 */
const csp = [
  `default-src 'self'`,
  `script-src 'self' 'unsafe-inline'${isDev ? ` 'unsafe-eval'` : ''} ${TURNSTILE}${vercelLive}`,
  `style-src 'self' 'unsafe-inline'`,
  `img-src 'self' data: blob:${mediaOrigin ? ` ${mediaOrigin}` : ''}${vercelLive}`,
  `font-src 'self' data:`,
  `connect-src 'self' ${TURNSTILE}${vercelLive}${isDev ? ' ws:' : ''}`,
  `frame-src 'self' ${TURNSTILE}${vercelLive}`,
  `worker-src 'self' blob:`,
  `object-src 'none'`,
  `base-uri 'self'`,
  `form-action 'self'`,
  `frame-ancestors 'self'`,
].join('; ')

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
]

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
  // Packages with Workers-specific builds (https://opennext.js.org/cloudflare/howtos/workerd)
  serverExternalPackages: ['jose', 'pg-cloudflare'],
  images: {
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
    ],
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  turbopack: {
    root: path.resolve(dirname),
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
