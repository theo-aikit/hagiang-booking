import type { CollectionConfig } from 'payload'
import { activeProductRead, isStaff, staffOnlyField } from '../lib/access'
import { syncInventory } from '../lib/inventory'
import { roomSku } from '../lib/sku'

export const RoomTypes: CollectionConfig = {
  slug: 'room-types',
  labels: { singular: 'Loại phòng', plural: 'Loại phòng' },
  admin: {
    useAsTitle: 'name',
    group: 'Đối tác & sản phẩm',
    defaultColumns: ['name', 'provider', 'capacity', 'quantity', 'weekdayPrice'],
  },
  access: { read: activeProductRead('provider'), create: isStaff, update: isStaff, delete: isStaff },
  hooks: {
    afterChange: [
      async ({ doc, req }) => {
        await syncInventory(req.payload, roomSku(doc.id), doc.active === false ? 0 : doc.quantity, req)
      },
    ],
  },
  fields: [
    {
      name: 'provider',
      type: 'relationship',
      relationTo: 'providers',
      required: true,
      index: true,
      filterOptions: { type: { equals: 'homestay' } },
    },
    { name: 'name', type: 'text', required: true, localized: true },
    { name: 'active', type: 'checkbox', defaultValue: true, admin: { position: 'sidebar' } },
    {
      type: 'row',
      fields: [
        { name: 'capacity', type: 'number', required: true, min: 1, defaultValue: 2, admin: { description: 'Số khách tối đa mỗi phòng (dorm: 1)' } },
        // Staff only: quantity minus the public units-left count would reveal held + sold.
        { name: 'quantity', type: 'number', required: true, min: 1, defaultValue: 1, access: { read: staffOnlyField }, admin: { description: 'Số phòng cùng loại' } },
        { name: 'bedType', type: 'text' },
      ],
    },
    {
      name: 'roomKind',
      type: 'select',
      defaultValue: 'private',
      options: [
        { label: 'Phòng riêng', value: 'private' },
        { label: 'Giường dorm', value: 'dorm_bed' },
        { label: 'Bungalow', value: 'bungalow' },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'weekdayPrice', type: 'number', required: true, min: 1, admin: { description: 'VND/đêm, CN–T5' } },
        { name: 'weekendPrice', type: 'number', min: 1, admin: { description: 'VND/đêm, tối T6–T7' } },
        { name: 'holidayPrice', type: 'number', min: 1, admin: { description: 'VND/đêm, ngày lễ' } },
      ],
    },
    {
      name: 'webDiscount',
      type: 'number',
      min: 0,
      defaultValue: 0,
      admin: { description: 'Giảm khi đặt trên web, VND/đêm. Phải nhỏ hơn mọi mức giá.' },
      // A discount at or above a price makes that night free on the web (issue #16).
      validate: (v: unknown, { siblingData }: { siblingData: Record<string, unknown> }) => {
        if (typeof v !== 'number' || v <= 0) return true
        const prices = [siblingData?.weekdayPrice, siblingData?.weekendPrice, siblingData?.holidayPrice].filter((p): p is number => typeof p === 'number')
        const lowest = Math.min(...prices)
        return prices.length && v >= lowest ? `Giảm giá web (${v}) phải nhỏ hơn giá thấp nhất (${lowest})` : true
      },
    },
    { name: 'breakfastIncluded', type: 'checkbox', defaultValue: false },
    { name: 'tags', type: 'text', hasMany: true, localized: true },
    { name: 'images', type: 'upload', relationTo: 'media', hasMany: true },
  ],
}
