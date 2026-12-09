import type { CollectionConfig } from 'payload'
import { isStaff } from '../lib/access'

/** Deposits are paid straight to the partner; staff record them here after checking with the partner. */
export const Deposits: CollectionConfig = {
  slug: 'deposits',
  labels: { singular: 'Tiền cọc', plural: 'Tiền cọc' },
  admin: { group: 'Đặt chỗ', defaultColumns: ['booking', 'provider', 'amount', 'confirmedAt'] },
  access: { read: isStaff, create: isStaff, update: isStaff, delete: isStaff },
  fields: [
    { name: 'booking', type: 'relationship', relationTo: 'bookings', required: true, index: true },
    { name: 'provider', type: 'relationship', relationTo: 'providers', required: true, index: true },
    { name: 'amount', type: 'number', required: true, min: 0 },
    { name: 'transferReference', type: 'text', admin: { description: 'Nội dung/mã giao dịch chuyển khoản' } },
    { name: 'confirmedAt', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
    { name: 'confirmedBy', type: 'relationship', relationTo: 'users' },
  ],
}
