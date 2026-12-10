import type { Payload } from 'payload'
import type { Booking } from '@/payload-types'

const nextMonth = (m: string) => {
  const [y, mo] = m.split('-').map(Number)
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`
}

export type CommissionLine = {
  bookingId: number
  code: string
  label: string
  startDay: string
  endDay?: string | null
  subtotal: number
  commissionPercent: number
  commission: number
}

/** Commission on one line, from the percent snapshotted at booking time (never the provider's current one). */
export const lineCommission = (subtotal: number, pct: number | null | undefined) => Math.round((subtotal * (pct ?? 0)) / 100)

/**
 * Lines of completed bookings for one provider and month. A line belongs to the month of its
 * start day (check-in or departure), in Vietnam dates.
 */
export const commissionLines = async (payload: Payload, month: string, providerId?: number): Promise<Map<number, CommissionLine[]>> => {
  const from = `${month}-01`
  const to = `${nextMonth(month)}-01`
  const res = await payload.find({
    collection: 'bookings',
    where: { and: [{ status: { equals: 'completed' } }, { 'items.startDay': { greater_than_equal: from } }, { 'items.startDay': { less_than: to } }] },
    overrideAccess: true,
    pagination: false,
    depth: 0,
    select: { code: true, items: true },
  })
  const out = new Map<number, CommissionLine[]>()
  for (const b of res.docs as Pick<Booking, 'id' | 'code' | 'items'>[])
    for (const i of b.items ?? []) {
      const pid = typeof i.provider === 'object' ? i.provider.id : i.provider
      if (i.startDay < from || i.startDay >= to || (providerId !== undefined && pid !== providerId)) continue
      if (!out.has(pid)) out.set(pid, [])
      out.get(pid)!.push({
        bookingId: b.id,
        code: b.code ?? String(b.id),
        label: i.label ?? i.sku,
        startDay: i.startDay,
        endDay: i.endDay,
        subtotal: i.subtotal,
        commissionPercent: i.commissionPercent ?? 0,
        commission: lineCommission(i.subtotal, i.commissionPercent),
      })
    }
  return out
}

/** `changed`: sent or paid statements whose bookings no longer match (e.g. a trip completed late). */
export type GenerateResult = { created: number; updated: number; skipped: number; changed: number }

/**
 * Build or refresh one statement per provider for `month` (issue #35). Draft statements are
 * recalculated; statements already sent or paid are left as they are.
 */
export const generateStatements = async (payload: Payload, month: string): Promise<GenerateResult> => {
  const byProvider = await commissionLines(payload, month)
  const result: GenerateResult = { created: 0, updated: 0, skipped: 0, changed: 0 }
  for (const [provider, lines] of byProvider) {
    const pcts = [...new Set(lines.map((l) => l.commissionPercent))]
    const data = {
      provider,
      month,
      bookingsCount: new Set(lines.map((l) => l.bookingId)).size,
      grossAmount: lines.reduce((s, l) => s + l.subtotal, 0),
      // One percent when every line shares it; otherwise see the CSV for per-line percents.
      commissionPercent: pcts.length === 1 ? pcts[0] : null,
      commissionAmount: lines.reduce((s, l) => s + l.commission, 0),
      bookings: [...new Set(lines.map((l) => l.bookingId))],
    }
    const existing = (
      await payload.find({
        collection: 'commission-statements',
        where: { and: [{ provider: { equals: provider } }, { month: { equals: month } }] },
        overrideAccess: true,
        limit: 1,
        depth: 0,
      })
    ).docs[0]
    if (!existing) {
      await payload.create({ collection: 'commission-statements', data: { ...data, status: 'draft' }, overrideAccess: true })
      result.created++
    } else if (existing.status === 'draft') {
      await payload.update({ collection: 'commission-statements', id: existing.id, data, overrideAccess: true })
      result.updated++
    } else {
      result.skipped++
      if (existing.commissionAmount !== data.commissionAmount || existing.bookingsCount !== data.bookingsCount) result.changed++
    }
  }
  return result
}

/** Spreadsheet apps run cells starting with = + - @ as formulas: neutralise them. */
const cell = (v: string | number | null | undefined) => {
  let s = v === null || v === undefined ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export const statementCsv = (providerName: string, month: string, lines: CommissionLine[]): string => {
  const rows = [
    ['Đối tác', 'Tháng', 'Mã đơn', 'Dòng', 'Ngày bắt đầu', 'Ngày kết thúc', 'Tạm tính (VND)', '% hoa hồng (chốt lúc đặt)', 'Hoa hồng (VND)'],
    ...lines.map((l) => [providerName, month, l.code, l.label, l.startDay, l.endDay ?? '', l.subtotal, l.commissionPercent, l.commission]),
    ['', '', '', 'Tổng', '', '', lines.reduce((s, l) => s + l.subtotal, 0), '', lines.reduce((s, l) => s + l.commission, 0)],
  ]
  // BOM so Excel opens Vietnamese text as UTF-8.
  return '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}
