import type { CollectionConfig } from 'payload'
import { activeProductRead, isStaff, staffOnlyField } from '../lib/access'
import { validateTime } from '../lib/validate'
import { syncInventory } from '../lib/inventory'
import { busSku } from '../lib/sku'

export const BusRoutes: CollectionConfig = {
  slug: 'bus-routes',
  labels: { singular: 'Tuyến xe', plural: 'Tuyến xe' },
  admin: {
    useAsTitle: 'name',
    group: 'Đối tác & sản phẩm',
    defaultColumns: ['name', 'operator', 'outboundDeparture', 'active'],
  },
  access: { read: activeProductRead('operator'), create: isStaff, update: isStaff, delete: isStaff },
  hooks: {
    afterChange: [
      async ({ doc, req }) => {
        for (const cabin of doc.cabins ?? []) {
          // seatsPerTrip is staff-only; never sync from a doc where it was stripped.
          if (typeof cabin.seatsPerTrip !== 'number') continue
          const total = doc.active === false ? 0 : cabin.seatsPerTrip
          await syncInventory(req.payload, busSku(doc.id, cabin.kind, 'outbound'), doc.outboundDeparture ? total : 0, req)
          await syncInventory(req.payload, busSku(doc.id, cabin.kind, 'return'), doc.returnDeparture ? total : 0, req)
        }
      },
    ],
  },
  fields: [
    { name: 'name', type: 'text', required: true, admin: { description: 'Ví dụ: Hà Nội ⇄ Hà Giang (cabin đêm)' } },
    {
      name: 'operator',
      type: 'relationship',
      relationTo: 'providers',
      required: true,
      index: true,
      filterOptions: { type: { equals: 'bus_operator' } },
    },
    { name: 'active', type: 'checkbox', defaultValue: true, admin: { position: 'sidebar' } },
    {
      type: 'row',
      fields: [
        { name: 'origin', type: 'text', required: true, defaultValue: 'Hà Nội' },
        { name: 'destinationName', type: 'text', required: true, defaultValue: 'Hà Giang' },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'outboundDeparture', type: 'text', required: true, validate: validateTime, admin: { description: 'Giờ đi, HH:mm' } },
        { name: 'returnDeparture', type: 'text', validate: validateTime, admin: { description: 'Giờ về, HH:mm' } },
        { name: 'durationHours', type: 'number', min: 0 },
      ],
    },
    {
      name: 'cabins',
      type: 'array',
      required: true,
      minRows: 1,
      labels: { singular: 'Loại cabin', plural: 'Loại cabin' },
      validate: (rows: unknown) => {
        const kinds = Array.isArray(rows) ? rows.map((r) => (r as { kind?: string }).kind) : []
        if (!kinds.length) return 'Cần ít nhất một loại cabin'
        return new Set(kinds).size === kinds.length ? true : 'Mỗi loại cabin chỉ khai báo một lần'
      },
      fields: [
        {
          name: 'kind',
          type: 'select',
          required: true,
          options: [
            { label: 'Cabin đơn', value: 'single' },
            { label: 'Cabin đôi', value: 'double' },
            { label: 'Giường nằm', value: 'sleeper' },
            { label: 'Limousine', value: 'limousine' },
          ],
        },
        // Staff only: seatsPerTrip minus the public cabins-left count would reveal held + sold.
        { name: 'seatsPerTrip', type: 'number', required: true, min: 1, access: { read: staffOnlyField }, admin: { description: 'Số cabin bán mỗi chuyến (1 cabin = 1 đơn vị tồn)' } },
        { name: 'personsPerCabin', type: 'number', required: true, min: 1, defaultValue: 1 },
        { name: 'oneWayPrice', type: 'number', required: true, min: 0, admin: { description: 'VND/cabin/chiều' } },
        { name: 'roundTripPrice', type: 'number', min: 0, admin: { description: 'VND/cabin, khứ hồi' } },
      ],
    },
    {
      name: 'pickupPoints',
      type: 'array',
      labels: { singular: 'Điểm đón', plural: 'Điểm đón' },
      fields: [
        { name: 'province', type: 'text', required: true },
        { name: 'address', type: 'text', required: true },
        { name: 'surcharge', type: 'number', min: 0, defaultValue: 0, admin: { description: 'Phụ thu/người/chiều' } },
      ],
    },
    { name: 'notes', type: 'textarea', localized: true },
  ],
}
