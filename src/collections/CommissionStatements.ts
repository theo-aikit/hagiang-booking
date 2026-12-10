import type { CollectionConfig } from 'payload'
import { isStaff } from '../lib/access'
import { validateMonth } from '../lib/validate'

export const CommissionStatements: CollectionConfig = {
  slug: 'commission-statements',
  labels: { singular: 'Bảng hoa hồng', plural: 'Bảng hoa hồng' },
  admin: { group: 'Đặt chỗ', defaultColumns: ['provider', 'month', 'bookingsCount', 'commissionAmount', 'status'] },
  access: { read: isStaff, create: isStaff, update: isStaff, delete: isStaff },
  indexes: [{ fields: ['provider', 'month'], unique: true }],
  fields: [
    { name: 'provider', type: 'relationship', relationTo: 'providers', required: true },
    { name: 'month', type: 'text', required: true, validate: validateMonth, admin: { description: 'YYYY-MM' } },
    {
      type: 'row',
      fields: [
        { name: 'bookingsCount', type: 'number', defaultValue: 0 },
        { name: 'grossAmount', type: 'number', defaultValue: 0 },
        { name: 'commissionPercent', type: 'number' },
        { name: 'commissionAmount', type: 'number', defaultValue: 0 },
      ],
    },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'draft',
      options: [
        { label: 'Nháp', value: 'draft' },
        { label: 'Đã gửi đối tác', value: 'sent' },
        { label: 'Đã thu', value: 'paid' },
      ],
    },
    { name: 'bookings', type: 'relationship', relationTo: 'bookings', hasMany: true },
  ],
}
