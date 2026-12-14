/**
 * Which deployment this is: `production`, `preview` (staging, PR previews) or `development`.
 * APP_ENV is set in wrangler.jsonc per Cloudflare environment. On Vercel, VERCEL_ENV is used
 * (kept so a rollback to Vercel still works). A Worker without APP_ENV counts as production, so a
 * misconfigured deploy fails closed (Turnstile required, real email adapter) instead of open.
 */
export type AppEnv = 'production' | 'preview' | 'development'

/** True inside a Cloudflare Worker (OpenNext), false in Node (CLI, tests, next dev/build). */
export const onWorkers = () => typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers'

export const appEnv = (): AppEnv => {
  const raw: string | undefined = process.env.APP_ENV || process.env.VERCEL_ENV
  if (raw === 'production' || raw === 'preview' || raw === 'development') return raw
  if (raw === 'staging') return 'preview'
  return onWorkers() ? 'production' : 'development'
}

export const isProductionDeploy = () => appEnv() === 'production'

/** Public origin of the production site when NEXT_PUBLIC_SITE_URL is not set (Vercel only). */
export const platformProductionUrl = () =>
  process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined
