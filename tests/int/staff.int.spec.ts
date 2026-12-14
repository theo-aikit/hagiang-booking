// @vitest-environment node
/**
 * Day 5: status flow and staff log, expiry cron, inventory window, notifications, commission.
 * Runs against the local D1 database (migrated, .wrangler/state). Creates its own fixtures and removes them.
 */
import { getPayload, type Payload } from 'payload'
import config from '@/payload.config'
import { run } from '@/lib/d1'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createBooking, type BookingInput } from '@/lib/booking'
import { generateStatements, statementCsv } from '@/lib/commission'
import { cronAuthorized, expireHolds } from '@/lib/cron'
import { addDays, todayVN } from '@/lib/days'
import { extendInventoryWindow } from '@/lib/inventory'
import { guestEmail, telegramText } from '@/lib/notify'

const TAG = `staff-${Date.now()}`
const NAME = `Khách ${TAG}`
let payload: Payload
let providerId: number
let roomId: number
const sku = () => `room:${roomId}`
const today = todayVN()
const day = (n: number) => addDays(today, n)
let seq = 0
const guest = (n: number, extra: Partial<BookingInput> = {}): BookingInput => ({
  locale: 'vi',
  name: NAME,
  phone: `0933${String(Date.now() % 1e4).padStart(4, '0')}${String(seq++).padStart(2, '0')}`,
  adults: 2,
  children: 0,
  lines: [{ kind: 'room', roomTypeId: roomId, checkIn: day(n), checkOut: day(n + 1), quantity: 1 }],
  ...extra,
})
const byCode = async (code: string) => (await payload.find({ collection: 'bookings', where: { code: { equals: code } }, limit: 1 })).docs[0]
const held = async (d: string) =>
  (await payload.find({ collection: 'inventory', where: { and: [{ sku: { equals: sku() } }, { day: { equals: d } }] }, limit: 1 })).docs[0]
const book = async (n: number, extra?: Partial<BookingInput>) => {
  const r = await createBooking(payload, guest(n, extra))
  if (!r.ok) throw new Error(`booking failed: ${r.error}`)
  return byCode(r.code)
}
const step = async (id: number, ...statuses: ('confirmed_by_staff' | 'deposit_pending' | 'deposited' | 'completed')[]) => {
  for (const status of statuses) await payload.update({ collection: 'bookings', id, data: { status } })
}

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  const dest = await payload.create({ collection: 'destinations', data: { name: `${TAG} dest`, slug: `${TAG}-dest` } })
  providerId = (
    await payload.create({
      collection: 'providers',
      data: { type: 'homestay', destination: dest.id, name: `${TAG} homestay`, slug: '', depositPercent: 50, commissionPercent: 10, bank: { bankBin: '970436', accountNumber: '1', accountName: 'X' } },
    })
  ).id
  roomId = (await payload.create({ collection: 'room-types', data: { provider: providerId, name: `${TAG} room`, capacity: 2, quantity: 5, weekdayPrice: 400000, weekendPrice: 400000 } })).id
}, 120_000)

afterAll(async () => {
  if (!payload) return
  await run(payload, `DELETE FROM "commission_statements" WHERE "provider_id" = ?`, providerId)
  await run(payload, `DELETE FROM "inventory_moves" WHERE "ref" IN (SELECT "hold_ref" FROM "bookings" WHERE "customer_name" = ?)`, NAME)
  await run(payload, `DELETE FROM "bookings" WHERE "customer_name" = ?`, NAME)
  await payload.delete({ collection: 'room-types', where: { name: { like: TAG } } })
  await run(payload, `DELETE FROM "inventory" WHERE "sku" = ?`, sku())
  await payload.delete({ collection: 'providers', where: { name: { like: TAG } } })
  await payload.delete({ collection: 'destinations', where: { slug: { like: TAG } } })
  await payload.delete({ collection: 'users', where: { email: { like: TAG } } })
}, 120_000)

describe('status flow (issue #31)', () => {
  it('allows only the next step, cancel or expire, and logs every change with who made it', async () => {
    const b = await book(3)
    await expect(payload.update({ collection: 'bookings', id: b.id, data: { status: 'deposited' } })).rejects.toThrow(/Không chuyển được/)
    await expect(payload.update({ collection: 'bookings', id: b.id, data: { status: 'completed' } })).rejects.toThrow(/Không chuyển được/)
    const staff = await payload.create({ collection: 'users', data: { email: `${TAG}-s@example.com`, password: 'Staff-pass-123', role: 'staff' } })
    await payload.update({ collection: 'bookings', id: b.id, data: { status: 'confirmed_by_staff' }, user: staff, overrideAccess: false })
    await step(b.id, 'deposit_pending', 'deposited')
    await expect(payload.update({ collection: 'bookings', id: b.id, data: { status: 'expired' } })).rejects.toThrow(/Không chuyển được/)
    const after = await payload.findByID({ collection: 'bookings', id: b.id })
    expect(after.staffLog?.map((l) => l.note)).toEqual([
      `Mới gửi yêu cầu → Đã gọi xác nhận (${TAG}-s@example.com)`,
      'Đã gọi xác nhận → Chờ cọc (Hệ thống)',
      'Chờ cọc → Đã cọc (Hệ thống)',
    ])
    expect(after.inventoryState).toBe('sold')
  })
})

describe('review fixes', () => {
  it('the staff log cannot be rewritten; notes are appended with the author', async () => {
    const b = await book(4)
    const staff = await payload.create({ collection: 'users', data: { email: `${TAG}-log@example.com`, password: 'Staff-pass-123', role: 'staff' } })
    await payload.update({ collection: 'bookings', id: b.id, data: { status: 'confirmed_by_staff' }, user: staff, overrideAccess: false })
    await payload.update({
      collection: 'bookings',
      id: b.id,
      data: { staffLog: [{ note: 'forged' }], addNote: 'Khách hẹn gọi lại 9h' },
      user: staff,
      overrideAccess: false,
    })
    const notes = (await payload.findByID({ collection: 'bookings', id: b.id })).staffLog?.map((l) => l.note)
    expect(notes).toEqual([`Mới gửi yêu cầu → Đã gọi xác nhận (${TAG}-log@example.com)`, `Khách hẹn gọi lại 9h (${TAG}-log@example.com)`])
  })

  it('staff cannot change snapshotted money on a booking; admins can', async () => {
    const b = await book(5)
    const staff = await payload.create({ collection: 'users', data: { email: `${TAG}-m@example.com`, password: 'Staff-pass-123', role: 'staff' } })
    const admin = await payload.create({ collection: 'users', data: { email: `${TAG}-a@example.com`, password: 'Admin-pass-123', role: 'admin' } })
    const items = b.items.map((i) => ({ ...i, commissionPercent: 0 }))
    await expect(payload.update({ collection: 'bookings', id: b.id, data: { items }, user: staff, overrideAccess: false })).rejects.toThrow(/Chỉ quản trị viên/)
    await expect(payload.update({ collection: 'bookings', id: b.id, data: { total: 1 }, user: staff, overrideAccess: false })).rejects.toThrow(/Chỉ quản trị viên/)
    // Saving the form unchanged is fine.
    await payload.update({ collection: 'bookings', id: b.id, data: { items: b.items, total: b.total }, user: staff, overrideAccess: false })
    await payload.update({ collection: 'bookings', id: b.id, data: { items }, user: admin, overrideAccess: false })
    expect((await payload.findByID({ collection: 'bookings', id: b.id })).items[0].commissionPercent).toBe(0)
  })

  it('a new booking must start as requested', async () => {
    const b = await book(6)
    await expect(
      payload.create({
        collection: 'bookings',
        data: { status: 'completed', customerName: NAME, phone: '0900000001', adults: 1, items: b.items.map(({ id: _id, ...i }) => i), total: b.total, locale: 'vi' },
      }),
    ).rejects.toThrow(/Mới gửi yêu cầu/)
  })

  it('confirming gives the guest a fresh payment window, so the cron does not expire it', async () => {
    const b = await book(7)
    await run(payload, `UPDATE "bookings" SET "hold_expires_at" = ? WHERE "id" = ?`, new Date(Date.now() - 60_000).toISOString(), b.id)
    await step(b.id, 'confirmed_by_staff', 'deposit_pending')
    const after = await payload.findByID({ collection: 'bookings', id: b.id })
    expect(new Date(after.holdExpiresAt!).getTime()).toBeGreaterThan(Date.now() + 23 * 3600_000)
    expect((await expireHolds(payload)).expired).not.toContain(b.code)
  })
})

describe('cron (issue #34)', () => {
  it('needs the exact bearer secret', () => {
    expect(cronAuthorized('Bearer abcdefghijklmnop1234', 'abcdefghijklmnop1234')).toBe(true)
    expect(cronAuthorized('Bearer abcdefghijklmnop123', 'abcdefghijklmnop1234')).toBe(false)
    expect(cronAuthorized(null, 'abcdefghijklmnop1234')).toBe(false)
    expect(cronAuthorized('Bearer short', 'short')).toBe(false)
    expect(cronAuthorized('Bearer ', undefined)).toBe(false)
  })

  it('the route refuses calls without the secret', async () => {
    const { GET } = await import('@/app/(public-api)/api/cron/route')
    const { NextRequest } = await import('next/server')
    expect((await GET(new NextRequest('http://localhost/api/cron'))).status).toBe(401)
    expect((await GET(new NextRequest('http://localhost/api/cron', { headers: { authorization: 'Bearer nope' } }))).status).toBe(401)
  })

  it('expires unpaid holds past their time, releases them, never touches deposited, and can run twice', async () => {
    const unpaid = await book(20)
    const pending = await book(20)
    await step(pending.id, 'confirmed_by_staff', 'deposit_pending')
    const paid = await book(20)
    await step(paid.id, 'confirmed_by_staff', 'deposit_pending', 'deposited')
    const fresh = await book(20)
    const past = new Date(Date.now() - 60_000).toISOString()
    await run(payload, `UPDATE "bookings" SET "hold_expires_at" = ? WHERE "id" IN (?, ?, ?)`, past, unpaid.id, pending.id, paid.id)
    expect((await held(day(20))).held).toBe(3)

    const r = await expireHolds(payload)
    expect(r.expired).toEqual(expect.arrayContaining([unpaid.code, pending.code]))
    expect(r.expired).not.toContain(paid.code)
    expect(r.expired).not.toContain(fresh.code)
    const row = await held(day(20))
    expect([row.held, row.sold]).toEqual([1, 1])
    expect((await payload.findByID({ collection: 'bookings', id: unpaid.id })).staffLog?.at(-1)?.note).toMatch(/Hết hạn giữ chỗ \(Cron/)

    const again = await expireHolds(payload)
    expect(again.expired.filter((c) => [unpaid.code, pending.code].includes(c))).toEqual([])
    expect((await held(day(20))).held).toBe(1)
  })

  it('extends the inventory window by inserting only missing days', async () => {
    const last = day(179)
    await payload.delete({ collection: 'inventory', where: { and: [{ sku: { equals: sku() } }, { day: { equals: last } }] } })
    expect(await held(last)).toBeUndefined()
    expect(await extendInventoryWindow(payload)).toBeGreaterThanOrEqual(1)
    expect((await held(last)).total).toBe(5)
    const [a, b] = await Promise.all([extendInventoryWindow(payload), extendInventoryWindow(payload)])
    expect(a + b).toBe(0)
  })
})

describe('notifications (issues #32, #33, #3)', () => {
  it('the Telegram message has the code, lines, totals and admin link but no guest details', async () => {
    const b = await book(30, { email: 'guest@example.com', note: 'secret note', zalo: '0999' })
    const text = telegramText(b)
    expect(text).toContain(b.code)
    expect(text).toContain(`/admin/collections/bookings/${b.id}`)
    expect(text).not.toMatch(new RegExp(`${b.phone}|guest@example|secret note|0999|${NAME}`))
  })

  it('emails the guest when the request arrives and when the deposit is due, in their language', async () => {
    const spy = vi.spyOn(payload, 'sendEmail')
    try {
      const b = await book(31, { email: 'guest@example.com', locale: 'en' })
      expect(spy).toHaveBeenCalledTimes(1)
      expect(spy.mock.calls[0][0]).toMatchObject({ to: 'guest@example.com', subject: `Booking request ${b.code} received` })
      await step(b.id, 'confirmed_by_staff')
      expect(spy).toHaveBeenCalledTimes(1)
      await step(b.id, 'deposit_pending')
      expect(spy).toHaveBeenCalledTimes(2)
      const msg = spy.mock.calls[1][0] as { text: string; html: string }
      expect(msg.text).toContain(`/en/lookup?code=${b.code}`)
      expect(msg.text + msg.html).not.toContain(b.phone)
      await book(32) // no email address: nothing sent
      expect(spy).toHaveBeenCalledTimes(2)
    } finally {
      spy.mockRestore()
    }
  })

  it('escapes HTML in guest emails and writes Vietnamese for vi bookings', async () => {
    const b = await book(33, { email: 'a@example.com' })
    const m = guestEmail({ ...b, items: [{ ...b.items[0], label: '<script>x</script>' }] }, 'received')
    expect(m.subject).toBe(`Đã nhận yêu cầu đặt chỗ ${b.code}`)
    expect(m.html).not.toContain('<script>')
    expect(m.html).toContain('&lt;script&gt;')
  })

  it('password reset sends an email', async () => {
    // forgotPassword calls the email adapter directly, not payload.sendEmail.
    const spy = vi.spyOn(payload.email, 'sendEmail')
    try {
      const u = await payload.create({ collection: 'users', data: { email: `${TAG}-reset@example.com`, password: 'Reset-pass-123', role: 'staff' } })
      await payload.forgotPassword({ collection: 'users', data: { email: u.email } })
      expect(spy).toHaveBeenCalledTimes(1)
      expect(spy.mock.calls[0][0]).toMatchObject({ to: u.email, subject: 'Đặt lại mật khẩu Hà Giang Booking' })
      expect((spy.mock.calls[0][0] as { html: string }).html).toMatch(/\/admin\/reset\/[a-f0-9]+/)
    } finally {
      spy.mockRestore()
    }
  })
})

describe('commission statements (issue #35)', () => {
  it('sums completed lines of the month with the snapshotted percent, keeps sent statements, exports safe CSV', async () => {
    const n = 60
    const month = day(n).slice(0, 7)
    const b1 = await book(n)
    await step(b1.id, 'confirmed_by_staff', 'deposit_pending', 'deposited', 'completed')
    // Percent changes after booking: the statement must still use the snapshot (10%).
    await payload.update({ collection: 'providers', id: providerId, data: { commissionPercent: 25 } })
    const notDone = await book(n)
    await step(notDone.id, 'confirmed_by_staff')

    const r = await generateStatements(payload, month)
    expect(r.created).toBeGreaterThanOrEqual(1)
    const st = (await payload.find({ collection: 'commission-statements', where: { and: [{ provider: { equals: providerId } }, { month: { equals: month } }] } })).docs[0]
    expect(st).toMatchObject({ bookingsCount: 1, grossAmount: b1.total, commissionPercent: 10, commissionAmount: Math.round(b1.total / 10), status: 'draft' })

    await payload.update({ collection: 'commission-statements', id: st.id, data: { status: 'sent' } })
    const again = await generateStatements(payload, month)
    expect(again.skipped).toBeGreaterThanOrEqual(1)
    expect(again.changed).toBe(0)

    const csv = statementCsv('=HYPERLINK("x")', month, [{ bookingId: 1, code: 'HG-HT-AAAAAA', label: '+cmd', startDay: day(n), subtotal: 100, commissionPercent: 10, commission: 10 }])
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
    expect(csv).toContain(`'+cmd`)
  })

  it('statement endpoints are staff-only', async () => {
    const endpoints = payload.collections['commission-statements'].config.endpoints || []
    const gen = endpoints.find((e) => e.path === '/generate')!
    const csv = endpoints.find((e) => e.path === '/:id/csv')!
    const anon = { payload, user: null, json: async () => ({ month: '2027-01' }), routeParams: { id: '1' } }
    expect((await gen.handler(anon as never)).status).toBe(403)
    expect((await csv.handler(anon as never)).status).toBe(403)
  })
})

describe('price guards (issue #16)', () => {
  it('refuses a web discount at or above a price, and a zero price override', async () => {
    await expect(
      payload.create({ collection: 'room-types', data: { provider: providerId, name: `${TAG} free`, capacity: 1, quantity: 1, weekdayPrice: 300000, weekendPrice: 200000, webDiscount: 200000 } }),
    ).rejects.toThrow(/Web Discount|Giảm giá web/)
    const row = await held(day(5))
    await expect(payload.update({ collection: 'inventory', id: row.id, data: { priceOverride: 0 } })).rejects.toThrow(/invalid/)
    await payload.update({ collection: 'room-types', id: roomId, data: { webDiscount: 50000 } })
    await expect(payload.update({ collection: 'inventory', id: row.id, data: { priceOverride: 50000 } })).rejects.toThrow(/lớn hơn mức giảm giá web/)
    await payload.update({ collection: 'inventory', id: row.id, data: { priceOverride: 50001 } })
    await payload.update({ collection: 'room-types', id: roomId, data: { webDiscount: 0 } })
  })
})
