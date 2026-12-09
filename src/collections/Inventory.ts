import type { CollectionConfig } from 'payload'
import { isStaff, publicRead } from '../lib/access'

/**
 * One row per sellable unit per day.
 * sku: "room:<roomTypeId>" or "bus:<busRouteId>:<cabinKind>:<outbound|return>".
 * day: "YYYY-MM-DD" (local Vietnam date, stored as text to avoid timezone shifts).
 */
export const Inventory: CollectionConfig = {
  slug: 'inventory',
  labels: { singular: 'Tồn chỗ', plural: 'Tồn chỗ' },
  admin: { useAsTitle: 'sku', group: 'Đặt chỗ', defaultColumns: ['sku', 'day', 'total', 'held', 'sold', 'closed'] },
  access: { read: publicRead, create: isStaff, update: isStaff, delete: isStaff },
  indexes: [{ fields: ['sku', 'day'], unique: true }],
  fields: [
    { name: 'sku', type: 'text', required: true, index: true },
    { name: 'day', type: 'text', required: true, index: true },
    {
      type: 'row',
      fields: [
        { name: 'total', type: 'number', required: true, min: 0 },
        { name: 'held', type: 'number', required: true, min: 0, defaultValue: 0 },
        { name: 'sold', type: 'number', required: true, min: 0, defaultValue: 0 },
      ],
    },
    { name: 'priceOverride', type: 'number', min: 0, admin: { description: 'Ghi đè giá cho ngày này' } },
    { name: 'closed', type: 'checkbox', defaultValue: false, admin: { description: 'Đóng bán ngày này' } },
  ],
}
