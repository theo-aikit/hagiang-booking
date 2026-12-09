import type { CollectionConfig } from 'payload'
import { isAdmin } from '../lib/access'

export const Users: CollectionConfig = {
  slug: 'users',
  admin: { useAsTitle: 'email', group: 'Hệ thống' },
  auth: true,
  access: {
    create: isAdmin,
    delete: isAdmin,
  },
  fields: [
    { name: 'name', type: 'text' },
    {
      name: 'role',
      type: 'select',
      required: true,
      defaultValue: 'staff',
      options: [
        { label: 'Quản trị', value: 'admin' },
        { label: 'Nhân viên', value: 'staff' },
      ],
      access: { update: ({ req: { user } }) => (user as { role?: string } | null)?.role === 'admin' },
    },
  ],
}
