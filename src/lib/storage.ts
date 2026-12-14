import { r2Storage } from '@payloadcms/storage-r2'
import { s3Storage } from '@payloadcms/storage-s3'
import type { Plugin } from 'payload'

/**
 * Cloudflare R2. On Workers through the R2 binding (no API keys; files served by the Worker at
 * /api/media/file/...); in Node (Vercel, local) through the S3 API, disabled (local disk) when
 * R2_BUCKET is not set.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const storagePlugins = (r2Binding?: any): Plugin[] =>
  r2Binding
    ? [r2Storage({ bucket: r2Binding, collections: { media: true }, alwaysInsertFields: true })]
    : [
  s3Storage({
    enabled: Boolean(process.env.R2_BUCKET),
    // Same schema with or without R2 (CI, local disk) and on Workers (r2Storage), so migrations match.
    alwaysInsertFields: true,
    collections: {
      media: {
        disablePayloadAccessControl: true,
        generateFileURL: ({ filename, prefix }) => {
          const key = prefix ? `${prefix}/${filename}` : filename
          return `${process.env.R2_PUBLIC_URL}/${key}`
        },
      },
    },
    bucket: process.env.R2_BUCKET || '',
    config: {
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID || '',
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
      },
      region: 'auto',
      endpoint: process.env.R2_ENDPOINT,
      forcePathStyle: true,
    },
  }),
]
