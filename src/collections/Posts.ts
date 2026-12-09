import type { CollectionConfig } from 'payload'
import { geoField } from '../fields/geo'
import { slugField } from '../fields/slug'
import { isStaff } from '../lib/access'

export const Posts: CollectionConfig = {
  slug: 'posts',
  labels: { singular: 'Bài cẩm nang', plural: 'Cẩm nang' },
  admin: { useAsTitle: 'title', group: 'Nội dung', defaultColumns: ['title', 'category', '_status'] },
  versions: { drafts: true },
  access: {
    read: ({ req: { user } }) => (user ? true : { _status: { equals: 'published' } }),
    create: isStaff,
    update: isStaff,
    delete: isStaff,
  },
  fields: [
    { name: 'title', type: 'text', required: true, localized: true },
    slugField('title'),
    {
      name: 'category',
      type: 'select',
      required: true,
      options: [
        { label: 'Kinh nghiệm', value: 'guide' },
        { label: 'Điểm đến', value: 'attraction' },
        { label: 'Lịch trình', value: 'itinerary' },
        { label: 'Ăn uống', value: 'food' },
      ],
    },
    { name: 'destination', type: 'relationship', relationTo: 'destinations' },
    { name: 'area', type: 'text' },
    { name: 'excerpt', type: 'textarea', localized: true },
    { name: 'cover', type: 'upload', relationTo: 'media' },
    { name: 'content', type: 'richText', localized: true },
    geoField,
    {
      name: 'seo',
      type: 'group',
      fields: [
        { name: 'metaTitle', type: 'text', localized: true },
        { name: 'metaDescription', type: 'textarea', localized: true },
      ],
    },
  ],
}
