import type { CollectionConfig } from 'payload'
import { isStaff } from '../lib/access'

export const BOOKING_STATUSES = [
  { label: 'Mới gửi yêu cầu', value: 'requested' },
  { label: 'Đã gọi xác nhận', value: 'confirmed_by_staff' },
  { label: 'Chờ cọc', value: 'deposit_pending' },
  { label: 'Đã cọc', value: 'deposited' },
  { label: 'Hoàn thành', value: 'completed' },
  { label: 'Hết hạn giữ chỗ', value: 'expired' },
  { label: 'Đã hủy', value: 'cancelled' },
] as const

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
const randomCode = (len = 6) =>
  Array.from({ length: len }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('')

type Item = { kind?: string }
export const bookingPrefix = (items: Item[] = []): string => {
  const kinds = new Set(items.map((i) => i.kind))
  if (kinds.size === 1 && kinds.has('room')) return 'HG-HT'
  if (kinds.size === 1 && kinds.has('bus')) return 'HG-XC'
  return 'HG-CB'
}

export const Bookings: CollectionConfig = {
  slug: 'bookings',
  labels: { singular: 'Đơn đặt', plural: 'Đơn đặt' },
  admin: {
    useAsTitle: 'code',
    group: 'Đặt chỗ',
    defaultColumns: ['code', 'customerName', 'phone', 'status', 'total', 'createdAt'],
    listSearchableFields: ['code', 'phone', 'customerName'],
  },
  // Public creation goes through the custom booking API (Day 4), not the REST endpoint.
  access: { read: isStaff, create: isStaff, update: isStaff, delete: isStaff },
  hooks: {
    beforeChange: [
      ({ data, operation }) => {
        if (operation === 'create' && !data.code) {
          data.code = `${bookingPrefix(data.items)}-${randomCode()}`
        }
        return data
      },
    ],
  },
  fields: [
    { name: 'code', type: 'text', unique: true, index: true, admin: { readOnly: true, position: 'sidebar' } },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'requested',
      index: true,
      options: [...BOOKING_STATUSES],
      admin: { position: 'sidebar' },
    },
    { name: 'holdExpiresAt', type: 'date', admin: { position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } } },
    {
      type: 'row',
      fields: [
        { name: 'customerName', type: 'text', required: true },
        { name: 'phone', type: 'text', required: true, index: true },
        { name: 'email', type: 'email' },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'adults', type: 'number', min: 1, defaultValue: 2 },
        { name: 'children', type: 'number', min: 0, defaultValue: 0 },
        { name: 'locale', type: 'select', defaultValue: 'vi', options: ['vi', 'en'].map((v) => ({ label: v, value: v })) },
      ],
    },
    {
      name: 'items',
      type: 'array',
      required: true,
      minRows: 1,
      labels: { singular: 'Dòng', plural: 'Dòng' },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'kind',
              type: 'select',
              required: true,
              options: [
                { label: 'Phòng', value: 'room' },
                { label: 'Vé xe', value: 'bus' },
              ],
            },
            { name: 'provider', type: 'relationship', relationTo: 'providers', required: true },
            { name: 'sku', type: 'text', required: true },
          ],
        },
        { name: 'roomType', type: 'relationship', relationTo: 'room-types', admin: { condition: (_, s) => s?.kind === 'room' } },
        { name: 'busRoute', type: 'relationship', relationTo: 'bus-routes', admin: { condition: (_, s) => s?.kind === 'bus' } },
        {
          type: 'row',
          fields: [
            { name: 'startDay', type: 'text', required: true, admin: { description: 'Nhận phòng / ngày đi, YYYY-MM-DD' } },
            { name: 'endDay', type: 'text', admin: { description: 'Trả phòng, YYYY-MM-DD (phòng)' } },
            { name: 'quantity', type: 'number', required: true, min: 1, defaultValue: 1 },
          ],
        },
        { name: 'pickupPoint', type: 'text', admin: { condition: (_, s) => s?.kind === 'bus' } },
        { name: 'label', type: 'text', admin: { description: 'Mô tả hiển thị cho khách' } },
        {
          type: 'row',
          fields: [
            { name: 'subtotal', type: 'number', required: true, min: 0 },
            { name: 'deposit', type: 'number', min: 0 },
          ],
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'total', type: 'number', required: true, min: 0 },
        { name: 'depositTotal', type: 'number', min: 0 },
      ],
    },
    { name: 'customerNote', type: 'textarea' },
    {
      name: 'staffLog',
      type: 'array',
      labels: { singular: 'Ghi chú', plural: 'Nhật ký xử lý' },
      fields: [
        { name: 'at', type: 'date', defaultValue: () => new Date().toISOString() },
        { name: 'note', type: 'textarea', required: true },
      ],
    },
  ],
}
