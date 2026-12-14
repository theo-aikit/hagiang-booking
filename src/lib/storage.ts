import { r2Storage } from '@payloadcms/storage-r2'
import type { Plugin } from 'payload'

/**
 * Media in Cloudflare R2 through the R2 binding (no API keys). Files are served by the app at
 * /api/media/file/..., so Payload's media access rules apply. Locally the binding is wrangler's
 * simulation (.wrangler/state).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const storagePlugins = (r2Binding: any): Plugin[] => [
  r2Storage({ bucket: r2Binding, collections: { media: true }, alwaysInsertFields: true }),
]
