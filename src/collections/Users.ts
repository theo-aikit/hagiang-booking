import type { CollectionConfig } from 'payload'
import { adminOrSelf, isAdmin } from '../lib/access'

export const Users: CollectionConfig = {
  slug: 'users',
  admin: { useAsTitle: 'email', group: 'Hệ thống' },
  auth: {
    // Payload's default lockout (5 tries, 10 min) lets anyone lock staff out and reveals
    // which emails exist. Brute force is handled by strong passwords + an edge rate limit
    // on /api/users/login (see docs/security.md, launch checklist).
    maxLoginAttempts: 0,
    // Build the reset link from the configured site URL, never from the request (no Host header
    // poisoning). We don't set Payload's serverURL: it would also turn on a strict CSRF origin list.
    forgotPassword: {
      generateEmailSubject: () => 'Đặt lại mật khẩu Hà Giang Booking',
      generateEmailHTML: (args) => {
        const site = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
        const url = `${site}/admin/reset/${encodeURIComponent(String(args?.token ?? ''))}`
        return `<p>Có yêu cầu đặt lại mật khẩu cho tài khoản này. Mở liên kết sau trong 1 giờ để đặt mật khẩu mới:</p><p><a href="${url}">${url}</a></p><p>Nếu không phải bạn yêu cầu, hãy bỏ qua email này.</p>`
      },
    },
  },
  access: {
    read: adminOrSelf,
    update: adminOrSelf,
    create: isAdmin,
    delete: isAdmin,
  },
  hooks: {
    beforeChange: [
      // The very first account (created from /admin on a fresh deploy) becomes admin.
      async ({ data, operation, req }) => {
        if (operation === 'create') {
          const { totalDocs } = await req.payload.count({ collection: 'users', overrideAccess: true, req })
          if (totalDocs === 0) data.role = 'admin'
        }
        return data
      },
    ],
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
      access: {
        create: ({ req: { user } }) => (user as { role?: string } | null)?.role === 'admin',
        update: ({ req: { user } }) => (user as { role?: string } | null)?.role === 'admin',
      },
    },
  ],
}
