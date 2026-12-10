import type { CollectionConfig } from 'payload'
import { isStaff } from '../lib/access'
import { validateDay } from '../lib/validate'

/**
 * One row per sellable unit per day.
 * sku: "room:<roomTypeId>" or "bus:<busRouteId>:<cabinKind>:<outbound|return>".
 * day: "YYYY-MM-DD" (local Vietnam date, stored as text to avoid timezone shifts).
 */
export const Inventory: CollectionConfig = {
  slug: 'inventory',
  labels: { singular: 'Tồn chỗ', plural: 'Tồn chỗ' },
  admin: { useAsTitle: 'sku', group: 'Đặt chỗ', defaultColumns: ['sku', 'day', 'total', 'held', 'sold', 'closed'] },
  // Staff only: per-day held/sold reveal partners' sales. Guests get availability
  // through a custom route that returns only what is bookable (Day 2).
  access: { read: isStaff, create: isStaff, update: isStaff, delete: isStaff },
  indexes: [{ fields: ['sku', 'day'], unique: true }],
  // DB CHECK constraints (migration add_inventory_checks) enforce held, sold >= 0 and held + sold <= total.
  fields: [
    { name: 'sku', type: 'text', required: true, index: true },
    { name: 'day', type: 'text', required: true, index: true, validate: (v: unknown) => validateDay(v, { required: true }) },
    {
      type: 'row',
      fields: [
        { name: 'total', type: 'number', required: true, min: 0 },
        { name: 'held', type: 'number', required: true, min: 0, defaultValue: 0, admin: { readOnly: true, description: 'Do hệ thống đặt chỗ cập nhật' } },
        { name: 'sold', type: 'number', required: true, min: 0, defaultValue: 0, admin: { readOnly: true } },
      ],
    },
    { name: 'priceOverride', type: 'number', min: 1, admin: { description: 'Ghi đè giá cho ngày này (để trống nếu không ghi đè; muốn ngừng bán thì dùng "Đóng bán")' } },
    { name: 'closed', type: 'checkbox', defaultValue: false, admin: { description: 'Đóng bán ngày này' } },
  ],
}
