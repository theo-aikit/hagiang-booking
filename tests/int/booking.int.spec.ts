// @vitest-environment node
/**
 * Booking flow: server pricing, atomic holds (D1 batch + ledger), status transitions, line checks.
 * Runs against the local D1 database (migrated, .wrangler/state). Creates its own fixtures and removes them.
 */
import { getPayload, type Payload } from 'payload'
import config from '@/payload.config'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createBooking, lineDeposit, parseBookingRequest, type BookingInput } from '@/lib/booking'
import { addDays, todayVN } from '@/lib/days'
import { normalizePhone } from '@/lib/phone'
import { deleteInventory, run } from '@/lib/d1'
import { firstUnavailable, ledgerState, newHoldRef, recordTransition, releaseOrphanHolds, takeHolds } from '@/lib/holds'
import { clientIp, hit } from '@/lib/rateLimit'
import { crc16, transferNote, vietQrPayload } from '@/lib/vietqr'

const TAG = `book-${Date.now()}`
let payload: Payload
let providerId: number
let otherProviderId: number
let roomId: number
let routeId: number
const skus: string[] = []
const today = todayVN()
const day = (n: number) => addDays(today, n)

let phoneSeq = 0
const guest = (lines: BookingInput['lines'], phone = `09${String(Date.now() % 1e6).padStart(6, '0')}${String(phoneSeq++ % 100).padStart(2, '0')}`): BookingInput => ({
  locale: 'vi',
  name: 'Khách thử',
  phone,
  adults: 2,
  children: 0,
  lines,
})
const inv = async (sku: string, d: string) =>
  (await payload.find({ collection: 'inventory', where: { and: [{ sku: { equals: sku } }, { day: { equals: d } }] }, limit: 1 })).docs[0]
const byCode = async (code: string) => (await payload.find({ collection: 'bookings', where: { code: { equals: code } }, limit: 1 })).docs[0]

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  const dest = await payload.create({ collection: 'destinations', data: { name: `${TAG} dest`, slug: `${TAG}-dest` } })
  const base = { destination: dest.id, bank: { bankBin: '970436', accountNumber: '0011223344', accountName: 'CHU NHA' }, depositPercent: 50, commissionPercent: 12 }
  providerId = (await payload.create({ collection: 'providers', data: { ...base, type: 'homestay', name: `${TAG} homestay`, slug: '' } })).id
  otherProviderId = (await payload.create({ collection: 'providers', data: { ...base, type: 'bus_operator', name: `${TAG} bus`, slug: '', commissionPercent: 8 } })).id
  roomId = (await payload.create({ collection: 'room-types', data: { provider: providerId, name: `${TAG} room`, capacity: 2, quantity: 1, weekdayPrice: 500000, weekendPrice: 500000 } })).id
  routeId = (
    await payload.create({
      collection: 'bus-routes',
      data: {
        name: `${TAG} route`,
        operator: otherProviderId,
        origin: 'Hà Nội',
        destinationName: 'Hà Giang',
        outboundDeparture: '21:00',
        returnDeparture: '20:00',
        cabins: [{ kind: 'double', seatsPerTrip: 2, personsPerCabin: 2, oneWayPrice: 400000, roundTripPrice: 700000 }],
        pickupPoints: [{ province: 'Hà Nội', address: `${TAG} Phố cổ`, surcharge: 0 }],
      },
    })
  ).id
  skus.push(`room:${roomId}`, `bus:${routeId}:double:outbound`, `bus:${routeId}:double:return`)
}, 120_000)

afterAll(async () => {
  if (!payload) return
  // Bookings holding units refuse delete through Payload; the fixtures' inventory rows go too, so delete in SQL.
  await run(payload, `DELETE FROM "bookings" WHERE "customer_name" = 'Khách thử'`)
  for (const sku of skus) await run(payload, `DELETE FROM "inventory_moves" WHERE "holds" LIKE ?`, `%"${sku}"%`)
  await payload.delete({ collection: 'bus-routes', where: { name: { like: TAG } } })
  await payload.delete({ collection: 'room-types', where: { name: { like: TAG } } })
  await deleteInventory(payload, skus)
  await payload.delete({ collection: 'providers', where: { name: { like: TAG } } })
  await payload.delete({ collection: 'destinations', where: { slug: { like: TAG } } })
}, 120_000)

describe('booking request validation', () => {
  const ok = { consent: true, name: 'A', phone: '0912 345 678', adults: 1, lines: [{ kind: 'room', roomTypeId: 1, checkIn: day(1), checkOut: day(2), quantity: 1 }] }
  it('accepts a valid request and normalises the phone', () => {
    const r = parseBookingRequest(ok, today)
    expect(r.ok && r.input.phone).toBe('0912345678')
  })
  it('rejects missing consent, bad phone, past or too long stays, and too many lines', () => {
    expect(parseBookingRequest({ ...ok, consent: undefined }, today)).toMatchObject({ ok: false, error: 'consent_required' })
    expect(parseBookingRequest({ ...ok, phone: '123' }, today)).toMatchObject({ ok: false, error: 'invalid_phone' })
    expect(parseBookingRequest({ ...ok, lines: [{ ...ok.lines[0], checkIn: day(-1) }] }, today)).toMatchObject({ ok: false, error: 'invalid_dates', line: 0 })
    expect(parseBookingRequest({ ...ok, lines: [{ ...ok.lines[0], checkOut: day(20) }] }, today)).toMatchObject({ ok: false, error: 'too_many_nights' })
    expect(parseBookingRequest({ ...ok, lines: Array(9).fill(ok.lines[0]) }, today)).toMatchObject({ ok: false, error: 'invalid_lines' })
    expect(parseBookingRequest({ ...ok, lines: [{ kind: 'bus', routeId: 1, cabinKind: 'constructor', trip: 'one_way', direction: 'outbound', day: day(1), persons: 1 }] }, today)).toMatchObject({ ok: false, error: 'invalid_line' })
    expect(parseBookingRequest({ ...ok, lines: [{ kind: 'bus', routeId: 1, cabinKind: 'double', trip: 'round_trip', day: day(3), returnDay: day(3), persons: 1 }] }, today)).toMatchObject({ ok: false, error: 'invalid_dates' })
  })
  it('normalises Vietnamese and foreign phone numbers', () => {
    expect(normalizePhone('+84 912-345-678')).toBe('0912345678')
    expect(normalizePhone('84912345678')).toBe('0912345678')
    expect(normalizePhone('+44 7700 900123')).toBe('+447700900123')
    expect(normalizePhone('hello')).toBeNull()
  })
})

describe('creating a booking', () => {
  it('prices on the server, snapshots commission and holds every night', async () => {
    const r = await createBooking(payload, guest([{ kind: 'room', roomTypeId: roomId, checkIn: day(3), checkOut: day(5), quantity: 1 }]))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.code).toMatch(/^HG-HT-[A-Z0-9]{6}$/)
    expect(r.total).toBe(1000000)
    expect(r.depositTotal).toBe(500000)
    const b = await byCode(r.code)
    expect(b.status).toBe('requested')
    expect(b.inventoryState).toBe('held')
    expect(b.consentAt).toBeTruthy()
    expect(b.items[0].commissionPercent).toBe(12)
    expect((await inv(`room:${roomId}`, day(3))).held).toBe(1)
    expect((await inv(`room:${roomId}`, day(4))).held).toBe(1)
    expect((await inv(`room:${roomId}`, day(5))).held).toBe(0)
  })

  it('lets only one of two concurrent requests take the last unit', async () => {
    const line = guest([{ kind: 'room', roomTypeId: roomId, checkIn: day(10), checkOut: day(11), quantity: 1 }])
    const results = await Promise.all([createBooking(payload, line), createBooking(payload, line), createBooking(payload, line)])
    expect(results.filter((r) => r.ok)).toHaveLength(1)
    expect(results.filter((r) => !r.ok).every((r) => !r.ok && r.error === 'unavailable')).toBe(true)
    expect((await inv(`room:${roomId}`, day(10))).held).toBe(1)
  })

  it('rolls back every hold when one line is unavailable', async () => {
    const r = await createBooking(
      payload,
      guest([
        { kind: 'bus', routeId, cabinKind: 'double', trip: 'one_way', direction: 'outbound', day: day(20), persons: 2 },
        { kind: 'room', roomTypeId: roomId, checkIn: day(10), checkOut: day(11), quantity: 1 },
      ]),
    )
    expect(r).toMatchObject({ ok: false, error: 'unavailable', line: 1 })
    expect((await inv(`bus:${routeId}:double:outbound`, day(20))).held).toBe(0)
  })

  it('holds both legs of a round trip and prices cabins, not people', async () => {
    const r = await createBooking(
      payload,
      guest([{ kind: 'bus', routeId, cabinKind: 'double', trip: 'round_trip', direction: 'outbound', day: day(30), returnDay: day(33), persons: 3, pickupPoint: `${TAG} Phố cổ` }]),
    )
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.code).toMatch(/^HG-XC-/)
    expect(r.total).toBe(1400000) // 2 cabins × 700,000 round trip
    const b = await byCode(r.code)
    expect(b.items[0]).toMatchObject({ sku: `bus:${routeId}:double:outbound`, startDay: day(30), endDay: day(33), quantity: 2, fareType: 'round_trip', commissionPercent: 8 })
    expect((await inv(`bus:${routeId}:double:outbound`, day(30))).held).toBe(2)
    expect((await inv(`bus:${routeId}:double:return`, day(33))).held).toBe(2)
  })

  it('refuses unknown pickup points and inactive products', async () => {
    expect(
      await createBooking(payload, guest([{ kind: 'bus', routeId, cabinKind: 'double', trip: 'one_way', direction: 'outbound', day: day(40), persons: 1, pickupPoint: 'somewhere else' }])),
    ).toMatchObject({ ok: false, error: 'not_found' })
    expect(await createBooking(payload, guest([{ kind: 'room', roomTypeId: 999999, checkIn: day(3), checkOut: day(4), quantity: 1 }]))).toMatchObject({ ok: false, error: 'not_found' })
  })
})

describe('status changes move inventory', () => {
  it('cancel releases held units and cannot be reopened; deposit turns held into sold', async () => {
    const r = await createBooking(payload, guest([{ kind: 'room', roomTypeId: roomId, checkIn: day(50), checkOut: day(51), quantity: 1 }]))
    if (!r.ok) throw new Error('setup failed')
    const b = await byCode(r.code)
    await payload.update({ collection: 'bookings', id: b.id, data: { status: 'cancelled' } })
    expect((await inv(`room:${roomId}`, day(50))).held).toBe(0)
    expect((await payload.findByID({ collection: 'bookings', id: b.id })).inventoryState).toBe('released')
    await expect(payload.update({ collection: 'bookings', id: b.id, data: { status: 'requested' } })).rejects.toThrow(/Không chuyển được/)

    const r2 = await createBooking(payload, guest([{ kind: 'room', roomTypeId: roomId, checkIn: day(50), checkOut: day(51), quantity: 1 }]))
    if (!r2.ok) throw new Error('unit was not released')
    const b2 = await byCode(r2.code)
    for (const status of ['confirmed_by_staff', 'deposit_pending', 'deposited'] as const)
      await payload.update({ collection: 'bookings', id: b2.id, data: { status } })
    const row = await inv(`room:${roomId}`, day(50))
    expect([row.held, row.sold]).toEqual([0, 1])
    await payload.update({ collection: 'bookings', id: b2.id, data: { status: 'cancelled' } })
    const after = await inv(`room:${roomId}`, day(50))
    expect([after.held, after.sold]).toEqual([0, 0])
  })

  it('refuses edits to dates or quantities while units are held, and ignores a client-set inventoryState', async () => {
    const r = await createBooking(payload, guest([{ kind: 'room', roomTypeId: roomId, checkIn: day(60), checkOut: day(61), quantity: 1 }]))
    if (!r.ok) throw new Error('setup failed')
    const b = await byCode(r.code)
    const items = b.items.map((i) => ({ ...i, endDay: day(62) }))
    await expect(payload.update({ collection: 'bookings', id: b.id, data: { items } })).rejects.toThrow(/không sửa/)
    await payload.update({ collection: 'bookings', id: b.id, data: { inventoryState: 'released', customerNote: 'x' } })
    expect((await payload.findByID({ collection: 'bookings', id: b.id })).inventoryState).toBe('held')
  })

  it('staff cannot delete bookings; lines must match their provider and sku (issue #7)', async () => {
    // On an empty database the first account becomes admin (Users hook): make sure ours is not the first.
    const first = (await payload.count({ collection: 'users' })).totalDocs
      ? null
      : await payload.create({ collection: 'users', data: { email: `${TAG}-first@example.com`, password: 'First-pass-123', role: 'admin' } })
    const staff = await payload.create({ collection: 'users', data: { email: `${TAG}-staff@example.com`, password: 'Staff-pass-123', role: 'staff' } })
    expect(staff.role).toBe('staff')
    try {
      const r = await createBooking(payload, guest([{ kind: 'room', roomTypeId: roomId, checkIn: day(70), checkOut: day(71), quantity: 1 }]))
      if (!r.ok) throw new Error('setup failed')
      const b = await byCode(r.code)
      await expect(payload.delete({ collection: 'bookings', id: b.id, overrideAccess: false, user: staff })).rejects.toThrow(/not allowed|forbidden/i)
      const base = { customerName: 'Khách thử', phone: '0900000000', total: 1, status: 'requested' as const }
      const line = { kind: 'room' as const, startDay: day(80), endDay: day(81), quantity: 1, subtotal: 1 }
      await expect(
        payload.create({ collection: 'bookings', data: { ...base, items: [{ ...line, provider: otherProviderId, roomType: roomId, sku: `room:${roomId}` }] } }),
      ).rejects.toThrow(/không thuộc đối tác/)
      await expect(
        payload.create({ collection: 'bookings', data: { ...base, items: [{ ...line, provider: providerId, roomType: roomId, sku: 'room:1' }] } }),
      ).rejects.toThrow(/sku/)
      const manual = await payload.create({ collection: 'bookings', data: { ...base, items: [{ ...line, provider: providerId, roomType: roomId, sku: `room:${roomId}` }] } })
      expect(manual.inventoryState).toBe('none')
    } finally {
      await payload.delete({ collection: 'users', id: staff.id })
      if (first) await payload.delete({ collection: 'users', id: first.id })
    }
  })
})

describe('abuse limits and races', () => {
  it('caps units per request after merging repeated lines', async () => {
    const line = { kind: 'bus' as const, routeId, cabinKind: 'double', trip: 'one_way' as const, direction: 'outbound' as const, day: day(90), persons: 12 }
    expect(await createBooking(payload, guest([line, line]))).toMatchObject({ ok: false, error: 'too_many_units' })
  })

  it('limits open requests per phone', async () => {
    const phone = '0988777666'
    for (let i = 0; i < 3; i++)
      expect((await createBooking(payload, guest([{ kind: 'bus', routeId, cabinKind: 'double', trip: 'one_way', direction: 'outbound', day: day(100 + i), persons: 1 }], phone))).ok).toBe(true)
    expect(await createBooking(payload, guest([{ kind: 'bus', routeId, cabinKind: 'double', trip: 'one_way', direction: 'outbound', day: day(110), persons: 1 }], phone))).toMatchObject({
      ok: false,
      error: 'too_many_open',
    })
  })

  it('two concurrent cancels release the units once', async () => {
    const r = await createBooking(payload, guest([{ kind: 'bus', routeId, cabinKind: 'double', trip: 'one_way', direction: 'outbound', day: day(120), persons: 2 }]))
    const other = await createBooking(payload, guest([{ kind: 'bus', routeId, cabinKind: 'double', trip: 'one_way', direction: 'outbound', day: day(120), persons: 2 }]))
    if (!r.ok || !other.ok) throw new Error('setup failed')
    const b = await byCode(r.code)
    await Promise.allSettled([
      payload.update({ collection: 'bookings', id: b.id, data: { status: 'cancelled' } }),
      payload.update({ collection: 'bookings', id: b.id, data: { status: 'expired' } }),
    ])
    // The other booking's unit stays held.
    expect((await inv(`bus:${routeId}:double:outbound`, day(120))).held).toBe(1)
  })

  it('refuses to delete a booking that still holds units', async () => {
    const r = await createBooking(payload, guest([{ kind: 'room', roomTypeId: roomId, checkIn: day(130), checkOut: day(131), quantity: 1 }]))
    if (!r.ok) throw new Error('setup failed')
    const b = await byCode(r.code)
    await expect(payload.delete({ collection: 'bookings', id: b.id })).rejects.toThrow(/Đã hủy/)
  })
})

describe('D1 guards (no transactions, issue #56)', () => {
  it('the database itself refuses overselling, negative counts and new holds on a closed day', async () => {
    const sku = `room:${roomId}`
    const d = day(140)
    await expect(run(payload, `UPDATE "inventory" SET "held" = "total" + 1 WHERE "sku" = ? AND "day" = ?`, sku, d)).rejects.toThrow(/inventory_counts_check/)
    await expect(run(payload, `UPDATE "inventory" SET "sold" = -1 WHERE "sku" = ? AND "day" = ?`, sku, d)).rejects.toThrow(/inventory_counts_check/)
    await run(payload, `UPDATE "inventory" SET "closed" = 1 WHERE "sku" = ? AND "day" = ?`, sku, d)
    await expect(run(payload, `UPDATE "inventory" SET "held" = "held" + 1 WHERE "sku" = ? AND "day" = ?`, sku, d)).rejects.toThrow(/inventory_closed/)
    await run(payload, `UPDATE "inventory" SET "closed" = 0 WHERE "sku" = ? AND "day" = ?`, sku, d)
  })

  it('a hold batch that hits the guard writes nothing, ledger included', async () => {
    const holds = [
      { sku: `room:${roomId}`, day: day(141), qty: 1 },
      { sku: `room:${roomId}`, day: day(142), qty: 1 },
    ]
    // Someone takes the second night between the pre-check and the batch: simulate with a full row.
    await run(payload, `UPDATE "inventory" SET "held" = "total" WHERE "sku" = ? AND "day" = ?`, holds[1].sku, holds[1].day)
    const ref = newHoldRef()
    expect(await takeHolds(payload, ref, holds)).toBe(1)
    expect((await inv(holds[0].sku, holds[0].day)).held).toBe(0)
    expect((await ledgerState(payload, ref)).state).toBe('none')
    await run(payload, `UPDATE "inventory" SET "held" = 0 WHERE "sku" = ? AND "day" = ?`, holds[1].sku, holds[1].day)
  })

  it('a deposit racing a cancel: exactly one wins and the counters stay consistent', async () => {
    const r = await createBooking(payload, guest([{ kind: 'room', roomTypeId: roomId, checkIn: day(143), checkOut: day(145), quantity: 1 }]))
    if (!r.ok) throw new Error('setup failed')
    const b = await byCode(r.code)
    await payload.update({ collection: 'bookings', id: b.id, data: { status: 'confirmed_by_staff' } })
    await payload.update({ collection: 'bookings', id: b.id, data: { status: 'deposit_pending' } })
    await Promise.allSettled([
      payload.update({ collection: 'bookings', id: b.id, data: { status: 'deposited' } }),
      payload.update({ collection: 'bookings', id: b.id, data: { status: 'cancelled' } }),
    ])
    const { state } = await ledgerState(payload, b.holdRef!)
    const row = await inv(`room:${roomId}`, day(143))
    // Either sold, or released (cancel after or instead of the deposit). Never held, never double counted.
    expect(state).not.toBe('held')
    expect([row.held, row.sold]).toEqual(state === 'sold' ? [0, 1] : [0, 0])
  })

  it('the expiry cron racing a deposit never frees a paid booking (one status change wins, the other writes nothing)', async () => {
    for (let n = 0; n < 3; n++) {
      const d = day(150 + n * 2)
      const r = await createBooking(payload, guest([{ kind: 'room', roomTypeId: roomId, checkIn: d, checkOut: addDays(d, 1), quantity: 1 }]))
      if (!r.ok) throw new Error('setup failed')
      const b = await byCode(r.code)
      await payload.update({ collection: 'bookings', id: b.id, data: { status: 'confirmed_by_staff' } })
      await payload.update({ collection: 'bookings', id: b.id, data: { status: 'deposit_pending' } })
      const results = await Promise.allSettled([
        payload.update({ collection: 'bookings', id: b.id, data: { status: 'deposited' } }),
        payload.update({ collection: 'bookings', id: b.id, data: { status: 'expired' }, context: { actor: 'Cron' } }),
      ])
      expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
      const final = (await payload.findByID({ collection: 'bookings', id: b.id, depth: 0 })).status
      const row = await inv(`room:${roomId}`, d)
      const { state } = await ledgerState(payload, b.holdRef!)
      if (final === 'deposited') expect([state, row.held, row.sold]).toEqual(['sold', 0, 1])
      else expect([final, state, row.held, row.sold]).toEqual(['expired', 'released', 0, 0])
    }
  })

  it('a status change already recorded (save failed afterwards) completes on retry without moving units twice', async () => {
    const d = day(160)
    const r = await createBooking(payload, guest([{ kind: 'room', roomTypeId: roomId, checkIn: d, checkOut: addDays(d, 1), quantity: 1 }]))
    if (!r.ok) throw new Error('setup failed')
    const b = await byCode(r.code)
    // Simulate: the batch went through, then the booking save failed.
    await recordTransition(payload, { bookingId: b.id, from: 'requested', to: 'cancelled', ref: b.holdRef!, inventory: 'released', fallback: 'held' })
    expect((await inv(`room:${roomId}`, d)).held).toBe(0)
    await payload.update({ collection: 'bookings', id: b.id, data: { status: 'cancelled' } })
    expect((await inv(`room:${roomId}`, d)).held).toBe(0)
    expect((await byCode(r.code)).inventoryState).toBe('released')
    // A different change from the same status is refused.
    const r2 = await createBooking(payload, guest([{ kind: 'room', roomTypeId: roomId, checkIn: d, checkOut: addDays(d, 1), quantity: 1 }]))
    if (!r2.ok) throw new Error('setup failed')
    const b2 = await byCode(r2.code)
    await recordTransition(payload, { bookingId: b2.id, from: 'requested', to: 'confirmed_by_staff', ref: b2.holdRef!, inventory: null, fallback: 'held' })
    await expect(payload.update({ collection: 'bookings', id: b2.id, data: { status: 'cancelled' } })).rejects.toThrow(/cập nhật ở nơi khác/)
    expect((await inv(`room:${roomId}`, d)).held).toBe(1)
  })

  it('looks up availability for many holds in one statement (D1 allows 100 bound variables)', async () => {
    const holds = Array.from({ length: 70 }, (_, i) => ({ sku: `room:${roomId}`, day: day(i + 1), qty: 1 }))
    const one = await Promise.all(holds.map((h) => firstUnavailable(payload, [h])))
    expect(await firstUnavailable(payload, holds)).toBe(one.findIndex((x) => x === 0))
  })

  it('the cron gives back holds whose booking was never created', async () => {
    const ref = newHoldRef()
    const holds = [{ sku: `room:${roomId}`, day: day(146), qty: 1 }]
    expect(await takeHolds(payload, ref, holds)).toBe(-1)
    expect((await inv(holds[0].sku, holds[0].day)).held).toBe(1)
    // Too recent: a booking may still be being created.
    expect(await releaseOrphanHolds(payload)).toBe(0)
    expect(await releaseOrphanHolds(payload, new Date(Date.now() + 20 * 60_000))).toBeGreaterThanOrEqual(1)
    expect((await inv(holds[0].sku, holds[0].day)).held).toBe(0)
    expect((await ledgerState(payload, ref)).state).toBe('released')
  })

  it('a booking that holds units has a ledger entry, and admin-created bookings hold nothing', async () => {
    const r = await createBooking(payload, guest([{ kind: 'room', roomTypeId: roomId, checkIn: day(147), checkOut: day(148), quantity: 1 }]))
    if (!r.ok) throw new Error('setup failed')
    const b = await byCode(r.code)
    expect(b.holdRef).toBeTruthy()
    expect((await ledgerState(payload, b.holdRef!)).state).toBe('held')
  })
})

describe('helpers', () => {
  it('rounds deposits to 1,000 VND', () => {
    expect(lineDeposit(1234567, 50)).toBe(617000)
    expect(lineDeposit(100000, null)).toBe(0)
  })
  it('builds a VietQR payload with a valid CRC', () => {
    expect(crc16('123456789')).toBe('29B1')
    const p = vietQrPayload({ bin: '970436', account: '0011223344', amount: 500000, note: 'HG-HT-ABC234' })
    expect(p.startsWith('000201010212')).toBe(true)
    expect(p).toContain('0010A000000727')
    expect(p).toContain('5406500000')
    expect(p).toContain('0810HGHTABC234')
    expect(p.slice(-4)).toBe(crc16(p.slice(0, -4)))
    expect(transferNote('Đặt-phòng #1')).toBe('Datphong 1')
  })
  it('keys rate limits on the Vercel client IP and on the /64 for IPv6', () => {
    expect(clientIp(new Headers({ 'x-vercel-forwarded-for': '1.2.3.4', 'x-forwarded-for': '9.9.9.9' }))).toBe('1.2.3.4')
    expect(clientIp(new Headers({ 'x-real-ip': '2001:db8:1:2:aaaa::1' }))).toBe('2001:db8:1:2::/64')
    expect(clientIp(new Headers({ 'cf-connecting-ip': '5.5.5.5', 'x-real-ip': '1.1.1.1' }))).toBe('1.1.1.1')
    expect(clientIp(new Headers())).toBe('unknown')
  })
  it('on Cloudflare Workers keys rate limits only on cf-connecting-ip (other headers are client-controlled)', () => {
    vi.stubGlobal('navigator', { userAgent: 'Cloudflare-Workers' })
    try {
      expect(clientIp(new Headers({ 'cf-connecting-ip': '5.5.5.5', 'x-real-ip': '1.1.1.1', 'x-forwarded-for': '2.2.2.2' }))).toBe('5.5.5.5')
      expect(clientIp(new Headers({ 'x-real-ip': '1.1.1.1' }))).toBe('unknown')
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('rate limits per key within a window', async () => {
    const limit = { name: `${TAG}-test`, max: 2, windowSeconds: 60 }
    const now = new Date()
    expect(await hit(payload, limit, 'k', now)).toBe(true)
    expect(await hit(payload, limit, 'k', now)).toBe(true)
    expect(await hit(payload, limit, 'k', now)).toBe(false)
    expect(await hit(payload, limit, 'other', now)).toBe(true)
    expect(await hit(payload, limit, 'k', new Date(now.getTime() + 61_000))).toBe(true)
  })
})
