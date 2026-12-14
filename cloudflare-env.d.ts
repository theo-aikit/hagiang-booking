import type { D1Database, Fetcher, ImagesBinding, R2Bucket } from '@cloudflare/workers-types'

// Cloudflare bindings used by the app (see wrangler.jsonc). Plain vars (APP_ENV, SITE_NOINDEX) and
// secrets are read through process.env like everywhere else, so they are not listed here.
declare global {
  interface CloudflareEnv {
    D1: D1Database
    R2: R2Bucket
    IMAGES: ImagesBinding
    ASSETS: Fetcher
  }
}
