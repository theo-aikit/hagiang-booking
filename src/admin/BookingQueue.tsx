import React from 'react'
import { getPayloadClient } from '@/lib/payload'

const OPEN = [
  { value: 'requested', label: 'Mới gửi, cần gọi xác nhận' },
  { value: 'confirmed_by_staff', label: 'Đã xác nhận, cần gửi thông tin cọc' },
  { value: 'deposit_pending', label: 'Chờ khách cọc' },
  { value: 'deposited', label: 'Đã cọc, chờ chuyến đi' },
] as const

/** Holds ending within the next 3 hours. Server component: runs once per request. */
const isoIn = (ms: number) => new Date(Date.now() + ms).toISOString()

const link = (status: string) => `/admin/collections/bookings?where[status][equals]=${status}&sort=holdExpiresAt`

/** Work queue above the bookings list: open bookings per status, each a link to the filtered list. */
export async function BookingQueue() {
  const payload = await getPayloadClient()
  const counts = await Promise.all(
    OPEN.map((s) => payload.count({ collection: 'bookings', where: { status: { equals: s.value } }, overrideAccess: true })),
  )
  const soon = await payload.count({
    collection: 'bookings',
    overrideAccess: true,
    where: {
      and: [
        { status: { in: ['requested', 'confirmed_by_staff', 'deposit_pending'] } },
        { holdExpiresAt: { greater_than_equal: isoIn(0) } },
        { holdExpiresAt: { less_than: isoIn(3 * 3600_000) } },
      ],
    },
  })
  // Past their hold but not yet expired (the cron runs once a day at 00:00 Vietnam time).
  const overdue = await payload.count({
    collection: 'bookings',
    overrideAccess: true,
    where: {
      and: [{ status: { in: ['requested', 'confirmed_by_staff', 'deposit_pending'] } }, { holdExpiresAt: { less_than: isoIn(0) } }],
    },
  })
  return (
    <nav aria-label="Đơn cần xử lý" className="gutter--left gutter--right" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, margin: '0 0 24px' }}>
      {OPEN.map((s, i) => (
        <a
          key={s.value}
          href={link(s.value)}
          style={{ display: 'grid', gap: 2, padding: '10px 14px', border: '1px solid var(--theme-elevation-150)', borderRadius: 6, textDecoration: 'none', minWidth: 180 }}
        >
          <strong style={{ fontSize: 22 }}>{counts[i].totalDocs}</strong>
          <span>{s.label}</span>
        </a>
      ))}
      {soon.totalDocs > 0 && (
        <p role="status" style={{ alignSelf: 'center', margin: 0, fontWeight: 700, color: 'var(--theme-error-500)' }}>
          {soon.totalDocs} đơn hết hạn giữ chỗ trong 3 giờ tới
        </p>
      )}
      {overdue.totalDocs > 0 && (
        <p role="status" style={{ alignSelf: 'center', margin: 0, fontWeight: 700, color: 'var(--theme-error-500)' }}>
          {overdue.totalDocs} đơn đã quá hạn giữ chỗ, sẽ tự hết hạn lúc 0 giờ (hoặc huỷ tay để nhả chỗ ngay)
        </p>
      )}
    </nav>
  )
}
