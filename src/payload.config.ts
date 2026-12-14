import type { EmailAdapter } from 'payload'
import { sqliteD1Adapter } from '@payloadcms/db-d1-sqlite'
import { resendAdapter } from '@payloadcms/email-resend'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import { getCloudflareContext, type CloudflareContext } from '@opennextjs/cloudflare'

import { Users } from './collections/Users'
import { Media } from './collections/Media'
import { Destinations } from './collections/Destinations'
import { CancellationPolicies } from './collections/CancellationPolicies'
import { Providers } from './collections/Providers'
import { RoomTypes } from './collections/RoomTypes'
import { BusRoutes } from './collections/BusRoutes'
import { Holidays } from './collections/Holidays'
import { Inventory } from './collections/Inventory'
import { RateLimits } from './collections/RateLimits'
import { Bookings } from './collections/Bookings'
import { Deposits } from './collections/Deposits'
import { CommissionStatements } from './collections/CommissionStatements'
import { Posts } from './collections/Posts'
import { storagePlugins } from './lib/storage'
import { isProductionDeploy, onWorkers } from './lib/env'
import { withApiGuard } from './lib/apiGuard'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

// Everything lives on Cloudflare: the database is D1 and media is R2, both through Worker bindings.
// On Workers (OpenNext) the bindings come from the request context. Everywhere else (Payload CLI,
// tests, `next dev`, the build) wrangler's getPlatformProxy gives the same bindings: local
// simulations in .wrangler/state, or the real ones with CLOUDFLARE_REMOTE=true (deploy migrations).
const cloudflare: CloudflareContext = onWorkers() ? await getCloudflareContext({ async: true }) : await platformProxy()
// sharp (resizing at upload) is native code and cannot run on Workers; Node keeps it.
const sharp = onWorkers() ? undefined : (await import('sharp')).default

function platformProxy(): Promise<CloudflareContext> {
  // Hidden from the bundler: wrangler is a dev tool and must never end up in the Worker.
  return import(/* webpackIgnore: true */ `${'__wrangler'.replaceAll('_', '')}`).then(({ getPlatformProxy }) =>
    getPlatformProxy({
      environment: process.env.CLOUDFLARE_ENV || undefined,
      remoteBindings: process.env.CLOUDFLARE_REMOTE === 'true',
      persist: process.env.WRANGLER_PERSIST_PATH ? { path: process.env.WRANGLER_PERSIST_PATH } : undefined,
    }),
  )
}

// Payload's default logger (pino-pretty) writes through fs, which Workers do not have.
const jsonLog =
  (level: string, fn: (...args: unknown[]) => void) => (objOrMsg: object | string, msg?: string) =>
    fn(JSON.stringify(typeof objOrMsg === 'string' ? { level, msg: objOrMsg } : { level, ...objOrMsg, msg: msg ?? (objOrMsg as { msg?: string }).msg }))
const workersLogger = {
  level: process.env.PAYLOAD_LOG_LEVEL || 'info',
  trace: jsonLog('trace', console.debug),
  debug: jsonLog('debug', console.debug),
  info: jsonLog('info', console.log),
  warn: jsonLog('warn', console.warn),
  error: jsonLog('error', console.error),
  fatal: jsonLog('fatal', console.error),
  silent: () => {},
}

const fromAddress = process.env.EMAIL_FROM || 'no-reply@example.com'
const fromName = process.env.EMAIL_FROM_NAME || 'Hà Giang Booking'
// Email (password reset, guest confirmations). Without RESEND_API_KEY Payload's console adapter
// logs every email (with guest addresses) in dev; in production we drop them instead so guest data
// never lands in the logs.
const email: EmailAdapter | undefined = process.env.RESEND_API_KEY
  ? resendAdapter({ apiKey: process.env.RESEND_API_KEY, defaultFromAddress: fromAddress, defaultFromName: fromName })
  : isProductionDeploy()
    ? () => ({
        name: 'disabled',
        defaultFromAddress: fromAddress,
        defaultFromName: fromName,
        sendEmail: async () => {
          console.warn('[email] RESEND_API_KEY is not set: email not sent')
        },
      })
    : undefined

export default buildConfig({
  email,
  admin: {
    user: Users.slug,
    importMap: { baseDir: path.resolve(dirname) },
    meta: { titleSuffix: ' · Hà Giang Booking' },
    // Not Gravatar: it would send a hash of every staff email to a third party (and the CSP blocks it).
    avatar: 'default',
  },
  collections: [
    Bookings,
    Deposits,
    CommissionStatements,
    Inventory,
    Providers,
    RoomTypes,
    BusRoutes,
    Destinations,
    CancellationPolicies,
    Holidays,
    Posts,
    Media,
    Users,
    RateLimits,
  ].map(withApiGuard),
  // Nothing uses GraphQL (the admin panel and the site use REST and the Local API), so it is off:
  // one less public surface to rate limit and test (issue #2).
  graphQL: { disable: true },
  localization: {
    locales: [
      { label: 'Tiếng Việt', code: 'vi' },
      { label: 'English', code: 'en' },
    ],
    defaultLocale: 'vi',
    fallback: true,
  },
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  // Cloudflare D1 (SQLite). Schema changes always go through migrations (pnpm migrate:create, pnpm migrate);
  // push stays off unless DB_PUSH=true on a throwaway local database.
  // D1 has no interactive transactions: inventory moves are atomic D1 batches (src/lib/holds.ts).
  db: sqliteD1Adapter({
    binding: cloudflare.env.D1,
    push: process.env.DB_PUSH === 'true',
    // AUTOINCREMENT: SQLite would otherwise reuse the id of the last deleted row, and inventory skus,
    // ledger entries and links embed ids (a new room type must never inherit an old one's inventory).
    autoIncrement: true,
  }),
  sharp,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  logger: onWorkers() ? (workersLogger as any) : undefined,
  plugins: [...storagePlugins(cloudflare.env.R2)],
})
