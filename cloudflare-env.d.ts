// Cloudflare bindings used by the app (see wrangler.jsonc). Plain vars (APP_ENV, SITE_NOINDEX) and
// secrets are read through process.env like everywhere else, so they are not listed here.
interface CloudflareEnv {
  R2: R2Bucket
  HYPERDRIVE: Hyperdrive
  IMAGES: ImagesBinding
  ASSETS: Fetcher
}
