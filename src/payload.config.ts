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

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

// Email (password reset, guest confirmations). Without RESEND_API_KEY Payload logs emails to the console.
const email = process.env.RESEND_API_KEY
  ? resendAdapter({
      apiKey: process.env.RESEND_API_KEY,
      defaultFromAddress: process.env.EMAIL_FROM || 'no-reply@example.com',
      defaultFromName: process.env.EMAIL_FROM_NAME || 'Hà Giang Booking',
    })
  : undefined

export default buildConfig({
  // Absolute links in emails (password reset) need the public URL.
  serverURL: process.env.NEXT_PUBLIC_SITE_URL || '',
  email,
  admin: {
    user: Users.slug,
    importMap: { baseDir: path.resolve(dirname) },
    meta: { titleSuffix: ' · Hà Giang Booking' },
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
  ],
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
