import type { CollectionConfig } from 'payload'
import { isStaff } from '../lib/access'
import { validateDay } from '../lib/validate'

export const Holidays: CollectionConfig = {
  slug: 'holidays',
  labels: { singular: 'Ngày lễ', plural: 'Ngày lễ' },
  admin: { useAsTitle: 'day', group: 'Danh mục', defaultColumns: ['day', 'name'] },
  access: { read: () => true, create: isStaff, update: isStaff, delete: isStaff },
  fields: [
    { name: 'day', type: 'text', required: true, unique: true, validate: (v: unknown) => validateDay(v, { required: true }), admin: { description: 'YYYY-MM-DD' } },
    { name: 'name', type: 'text', required: true },
  ],
}
