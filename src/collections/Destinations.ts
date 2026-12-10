import type { CollectionConfig } from 'payload'
import { slugField } from '../fields/slug'
import { isStaff, publicRead } from '../lib/access'

export const Destinations: CollectionConfig = {
  slug: 'destinations',
  labels: { singular: 'Điểm đến', plural: 'Điểm đến' },
  admin: { useAsTitle: 'name', group: 'Danh mục' },
  access: { read: publicRead, create: isStaff, update: isStaff, delete: isStaff },
  fields: [
    { name: 'name', type: 'text', required: true, localized: true },
    slugField(),
    { name: 'summary', type: 'textarea', localized: true },
    { name: 'heroImage', type: 'upload', relationTo: 'media' },
    {
      name: 'areas',
      type: 'array',
      labels: { singular: 'Khu vực', plural: 'Khu vực' },
      admin: { description: 'Các chặng trên vòng cung, ví dụ Quản Bạ, Yên Minh, Đồng Văn' },
      fields: [
        { name: 'name', type: 'text', required: true },
        { name: 'code', type: 'text', required: true },
        { name: 'summary', type: 'textarea', localized: true, admin: { description: 'Giới thiệu ngắn ở trang chặng' } },
      ],
    },
  ],
}
