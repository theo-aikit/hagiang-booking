/**
 * Security regression tests: what anonymous visitors and staff may read or change.
 * Runs against DATABASE_URL (migrated). Creates its own fixtures and removes them.
 */
import { getPayload, type Payload } from 'payload'
import config from '@/payload.config'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Provider, User } from '@/payload-types'

const TAG = `acl-${Date.now()}`
let payload: Payload
let admin: User
let staff: User
let provider: Provider
let inactiveProvider: Provider
let bookingId: number
const roomSkus: string[] = []

const asAnon = { overrideAccess: false as const, user: null }

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  const dest = await payload.create({
    collection: 'destinations',
    data: { name: `${TAG} dest`, slug: `${TAG}-dest` },
  })
  admin = await payload.create({
    collection: 'users',
    data: { email: `${TAG}-admin@example.com`, password: 'Admin-pass-123', role: 'admin' },
  })
  staff = await payload.create({
    collection: 'users',
    data: { email: `${TAG}-staff@example.com`, password: 'Staff-pass-123', role: 'staff' },
  })
  const base = {
    type: 'homestay' as const,
    destination: dest.id,
    contact: { phone: '0900000000', ownerName: 'Owner' },
    bank: { bankBin: '970436', accountNumber: '123456789', accountName: 'OWNER NAME' },
    commissionPercent: 10,
  }
  provider = await payload.create({ collection: 'providers', data: { ...base, name: `${TAG} active`, slug: '' } })
  inactiveProvider = await payload.create({
    collection: 'providers',
    data: { ...base, name: `${TAG} inactive`, slug: '', active: false },
  })
  for (const p of [provider, inactiveProvider]) {
    const room = await payload.create({
      collection: 'room-types',
      data: { provider: p.id, name: `${TAG} room ${p.id}`, capacity: 2, quantity: 1, weekdayPrice: 100000 },
    })
    roomSkus.push(`room:${room.id}`)
  }
  const booking = await payload.create({
    collection: 'bookings',
    data: {
      status: 'requested',
      customerName: 'Guest',
      phone: '0911111111',
      total: 100000,
      items: [{ kind: 'room', provider: provider.id, sku: 'room:0', startDay: '2027-01-01', endDay: '2027-01-02', quantity: 1, subtotal: 100000 }],
    },
  })
  bookingId = booking.id
}, 120_000)

afterAll(async () => {
  if (!payload) return
  await payload.delete({ collection: 'bookings', id: bookingId })
  await payload.delete({ collection: 'room-types', where: { name: { like: TAG } } })
  await payload.delete({ collection: 'inventory', where: { sku: { in: roomSkus } } })
  await payload.delete({ collection: 'providers', where: { name: { like: TAG } } })
  await payload.delete({ collection: 'destinations', where: { slug: { like: TAG } } })
  await payload.delete({ collection: 'users', where: { email: { like: TAG } } })
}, 120_000)

describe('anonymous visitors', () => {
  it('cannot read private collections', async () => {
    for (const collection of ['bookings', 'deposits', 'commission-statements', 'users'] as const) {
      await expect(payload.find({ collection, ...asAnon })).rejects.toThrow()
    }
  })

  it('cannot create bookings through the collection API', async () => {
    await expect(
      payload.create({
        collection: 'bookings',
        ...asAnon,
        data: { status: 'requested', customerName: 'x', phone: '1', total: 0, items: [] },
      }),
    ).rejects.toThrow()
  })

  it('do not see provider contact, bank or commission, even through relationships', async () => {
    const p = await payload.findByID({ collection: 'providers', id: provider.id, ...asAnon })
    expect(p).not.toHaveProperty('contact')
    expect(p).not.toHaveProperty('bank')
    expect(p).not.toHaveProperty('commissionPercent')

    const rooms = await payload.find({
      collection: 'room-types',
      where: { provider: { equals: provider.id } },
      depth: 1,
      ...asAnon,
    })
    const nested = rooms.docs[0]?.provider as unknown as Record<string, unknown>
    expect(nested).toBeTypeOf('object')
    expect(nested).not.toHaveProperty('bank')
    expect(nested).not.toHaveProperty('contact')
    expect(nested).not.toHaveProperty('commissionPercent')
  })

  it('do not see inactive providers or their rooms', async () => {
    await expect(payload.findByID({ collection: 'providers', id: inactiveProvider.id, ...asAnon })).rejects.toThrow()
    const rooms = await payload.find({
      collection: 'room-types',
      where: { provider: { equals: inactiveProvider.id } },
      ...asAnon,
    })
    expect(rooms.totalDocs).toBe(0)
  })
})

describe('staff', () => {
  const asStaff = () => ({ overrideAccess: false as const, user: { ...staff, collection: 'users' as const } })

  it('cannot change another user', async () => {
    await expect(
      payload.update({ collection: 'users', id: admin.id, data: { email: `${TAG}-x@example.com` }, ...asStaff() }),
    ).rejects.toThrow()
  })

  it('cannot promote themselves to admin', async () => {
    const updated = await payload.update({ collection: 'users', id: staff.id, data: { role: 'admin' }, ...asStaff() })
    expect(updated.role).toBe('staff')
  })

  it('only see their own user record', async () => {
    const users = await payload.find({ collection: 'users', ...asStaff() })
    expect(users.docs.map((u) => u.id)).toEqual([staff.id])
  })

  it('can read bookings and provider bank details', async () => {
    const b = await payload.findByID({ collection: 'bookings', id: bookingId, ...asStaff() })
    expect(b.code).toMatch(/^HG-HT-[2-9A-Z]{6}$/)
    const p = await payload.findByID({ collection: 'providers', id: provider.id, ...asStaff() })
    expect(p.bank?.accountNumber).toBe('123456789')
  })
})
