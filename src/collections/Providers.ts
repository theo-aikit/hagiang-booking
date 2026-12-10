import type { CollectionConfig } from 'payload'
import { geoField } from '../fields/geo'
import { slugField } from '../fields/slug'
import { isStaff, staffOnlyField } from '../lib/access'

export const PROVIDER_TYPES = [
  { label: 'Homestay', value: 'homestay' },
  { label: 'Nhà xe', value: 'bus_operator' },
  { label: 'Thuê xe máy', value: 'motorbike' },
  { label: 'Easy rider', value: 'easy_rider' },
] as const

export const Providers: CollectionConfig = {
  slug: 'providers',
  labels: { singular: 'Đối tác', plural: 'Đối tác' },
  admin: {
    useAsTitle: 'name',
    group: 'Đối tác & sản phẩm',
    defaultColumns: ['name', 'type', 'area', 'active', 'commissionPercent'],
  },
  access: {
    // Public site only sees active providers; private fields are guarded per field.
    read: ({ req: { user } }) => (user ? true : { active: { equals: true } }),
    create: isStaff,
    update: isStaff,
    delete: isStaff,
  },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'name', type: 'text', required: true },
        { name: 'type', type: 'select', required: true, options: [...PROVIDER_TYPES] },
      ],
    },
    slugField(),
    { name: 'active', type: 'checkbox', defaultValue: true, admin: { position: 'sidebar' } },
    {
      name: 'isDemo',
      type: 'checkbox',
      defaultValue: false,
      admin: { position: 'sidebar', description: 'Dữ liệu mẫu, không phải đối tác thật' },
    },
    { name: 'destination', type: 'relationship', relationTo: 'destinations', required: true },
    { name: 'area', type: 'text', admin: { description: 'Mã khu vực trong điểm đến, ví dụ dong-van' } },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Giới thiệu',
          fields: [
            { name: 'shortDescription', type: 'textarea', localized: true },
            { name: 'description', type: 'richText', localized: true },
            { name: 'images', type: 'upload', relationTo: 'media', hasMany: true },
            {
              name: 'amenities',
              type: 'select',
              hasMany: true,
              options: [
                'wifi', 'breakfast', 'hot_water', 'heater', 'air_conditioning', 'parking',
                'motorbike_rental', 'restaurant', 'mountain_view', 'pickup',
              ].map((v) => ({ label: v, value: v })),
            },
          ],
        },
        {
          label: 'Vị trí & liên hệ',
          fields: [
            { name: 'address', type: 'text' },
            geoField,
            {
              name: 'contact',
              type: 'group',
              access: { read: staffOnlyField },
              fields: [
                { name: 'ownerName', type: 'text' },
                { name: 'phone', type: 'text' },
                { name: 'zalo', type: 'text' },
                { name: 'email', type: 'email' },
              ],
            },
          ],
        },
        {
          label: 'Thanh toán & hoa hồng',
          fields: [
            {
              name: 'bank',
              type: 'group',
              // Shown to a guest only through the booking route, after staff confirm the request.
              access: { read: staffOnlyField },
              admin: { description: 'Khách cọc thẳng vào tài khoản này qua VietQR' },
              fields: [
                { name: 'bankBin', type: 'text', admin: { description: 'Mã BIN ngân hàng (VietQR), ví dụ 970436' } },
                { name: 'accountNumber', type: 'text' },
                { name: 'accountName', type: 'text' },
              ],
            },
            {
              name: 'depositPercent',
              type: 'number',
              defaultValue: 50,
              min: 0,
              max: 100,
            },
            {
              name: 'commissionPercent',
              type: 'number',
              min: 0,
              max: 100,
              access: { read: staffOnlyField },
              admin: { description: 'Mức % do kế hoạch kinh doanh quyết định' },
            },
            { name: 'cancellationPolicy', type: 'relationship', relationTo: 'cancellation-policies' },
          ],
        },
      ],
    },
  ],
}
