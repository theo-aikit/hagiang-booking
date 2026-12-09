import type { CollectionConfig } from 'payload'
import { isStaff } from '../lib/access'

export const CancellationPolicies: CollectionConfig = {
  slug: 'cancellation-policies',
  labels: { singular: 'Chính sách hủy', plural: 'Chính sách hủy' },
  admin: { useAsTitle: 'name', group: 'Danh mục' },
  access: { read: () => true, create: isStaff, update: isStaff, delete: isStaff },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'summary', type: 'textarea', localized: true },
    {
      name: 'rules',
      type: 'array',
      admin: { description: 'Hủy trước ít nhất N ngày thì mất X% tiền đêm đầu (0 = miễn phí)' },
      fields: [
        { name: 'minDaysBefore', type: 'number', required: true, min: 0 },
        { name: 'feePercent', type: 'number', required: true, min: 0, max: 100 },
      ],
    },
  ],
}
