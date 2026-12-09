import type { Field } from 'payload'

/** Plain lat/lng (no PostGIS needed on Neon/Supabase). */
export const geoField: Field = {
  name: 'geo',
  type: 'group',
  admin: { description: 'Toạ độ để hiển thị bản đồ' },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'lat', type: 'number', min: -90, max: 90 },
        { name: 'lng', type: 'number', min: -180, max: 180 },
      ],
    },
  ],
}
