import type { CollectionConfig, PayloadRequest } from 'payload'
import { isStaff } from '../lib/access'
import { commissionLines, generateStatements, statementCsv } from '../lib/commission'
import { validateMonth } from '../lib/validate'

const forbidden = () => Response.json({ error: 'forbidden' }, { status: 403 })

export const CommissionStatements: CollectionConfig = {
  slug: 'commission-statements',
  labels: { singular: 'Bảng hoa hồng', plural: 'Bảng hoa hồng' },
  admin: {
    group: 'Đặt chỗ',
    defaultColumns: ['provider', 'month', 'bookingsCount', 'grossAmount', 'commissionAmount', 'status'],
    components: { beforeList: ['/admin/GenerateStatements#GenerateStatements'] },
  },
  defaultSort: '-month',
  access: { read: isStaff, create: isStaff, update: isStaff, delete: isStaff },
  endpoints: [
    {
      // POST /api/commission-statements/generate { month: "YYYY-MM" } (staff only)
      path: '/generate',
      method: 'post',
      handler: async (req: PayloadRequest) => {
        if (!req.user) return forbidden()
        const body = (await req.json?.().catch(() => null)) as { month?: unknown } | null
        if (validateMonth(body?.month) !== true) return Response.json({ error: 'month must be YYYY-MM' }, { status: 400 })
        return Response.json(await generateStatements(req.payload, body!.month as string))
      },
    },
    {
      // GET /api/commission-statements/:id/csv (staff only): per-line detail for the partner.
      path: '/:id/csv',
      method: 'get',
      handler: async (req: PayloadRequest) => {
        if (!req.user) return forbidden()
        const id = Number(req.routeParams?.id)
        if (!Number.isInteger(id) || id <= 0) return Response.json({ error: 'not found' }, { status: 404 })
        const st = await req.payload.findByID({ collection: 'commission-statements', id, depth: 1, req, overrideAccess: false, disableErrors: true })
        if (!st) return Response.json({ error: 'not found' }, { status: 404 })
        const provider = typeof st.provider === 'object' ? st.provider : null
        const providerId = provider ? provider.id : (st.provider as number)
        const lines = (await commissionLines(req.payload, st.month, providerId)).get(providerId) ?? []
        return new Response(statementCsv(provider?.name ?? String(providerId), st.month, lines), {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="hoa-hong-${providerId}-${st.month}.csv"`,
            'Cache-Control': 'no-store',
          },
        })
      },
    },
  ],
  indexes: [{ fields: ['provider', 'month'], unique: true }],
  fields: [
    { name: 'provider', type: 'relationship', relationTo: 'providers', required: true },
    { name: 'month', type: 'text', required: true, validate: validateMonth, admin: { description: 'YYYY-MM' } },
    {
      type: 'row',
      fields: [
        { name: 'bookingsCount', type: 'number', defaultValue: 0 },
        { name: 'grossAmount', type: 'number', defaultValue: 0 },
        { name: 'commissionPercent', type: 'number', admin: { description: 'Trống nếu các dòng có % khác nhau; xem CSV' } },
        { name: 'commissionAmount', type: 'number', defaultValue: 0 },
      ],
    },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'draft',
      options: [
        { label: 'Nháp', value: 'draft' },
        { label: 'Đã gửi đối tác', value: 'sent' },
        { label: 'Đã thu', value: 'paid' },
      ],
    },
    { name: 'bookings', type: 'relationship', relationTo: 'bookings', hasMany: true },
    {
      name: 'csv',
      type: 'ui',
      admin: { components: { Field: '/admin/StatementCsvLink#StatementCsvLink' } },
    },
  ],
}
