import type { CollectionConfig } from 'payload'
import { isAdmin } from '../lib/access'

/**
 * Fixed-window counters for public routes (booking, lookup). Keys are SHA-256 hashes,
 * so no raw IP or phone number is stored. Written only by src/lib/rateLimit.ts.
 */
export const RateLimits: CollectionConfig = {
  slug: 'rate-limits',
  labels: { singular: 'Giới hạn truy cập', plural: 'Giới hạn truy cập' },
  admin: { hidden: true },
  access: { read: isAdmin, create: () => false, update: () => false, delete: isAdmin },
  fields: [
    { name: 'key', type: 'text', required: true, unique: true, index: true },
    { name: 'windowStart', type: 'date', required: true },
    { name: 'count', type: 'number', required: true, defaultValue: 0 },
  ],
}
