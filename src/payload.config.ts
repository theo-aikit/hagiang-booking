import type { EmailAdapter } from 'payload'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { resendAdapter } from '@payloadcms/email-resend'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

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
import { withApiGuard } from './lib/apiGuard'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const fromAddress = process.env.EMAIL_FROM || 'no-reply@example.com'
const fromName = process.env.EMAIL_FROM_NAME || 'Hà Giang Booking'
// Email (password reset, guest confirmations). Without RESEND_API_KEY Payload's console adapter
// logs every email (with guest addresses) in dev; in production we drop them instead so guest data
// never lands in the logs.
const email: EmailAdapter | undefined = process.env.RESEND_API_KEY
  ? resendAdapter({ apiKey: process.env.RESEND_API_KEY, defaultFromAddress: fromAddress, defaultFromName: fromName })
  : process.env.VERCEL_ENV === 'production'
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
  db: postgresAdapter({
    // On Vercel use Neon's -pooler connection string; keep the per-instance pool small.
    pool: { connectionString: process.env.DATABASE_URL || '', max: Number(process.env.DB_POOL_MAX || 5) },
    // Schema changes always go through migrations (pnpm migrate:create, pnpm migrate).
    // Set DB_PUSH=true only on a throwaway local DB for quick experiments.
    push: process.env.DB_PUSH === 'true',
  }),
  sharp,
  plugins: [...storagePlugins()],
})
