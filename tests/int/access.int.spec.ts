// @vitest-environment node
/**
 * Security regression tests: what anonymous visitors and staff may read or change.
 * Runs against the local D1 database (migrated, .wrangler/state). Creates its own fixtures and removes them.
 */
import { deleteInventory } from '@/lib/d1'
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
/** Payload's Forbidden / not-found-by-access errors, not unrelated DB or validation errors. */
const FORBIDDEN = /not allowed|forbidden|not found/i
const HIDDEN_PATH = /cannot be queried/i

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
  const roomIds: number[] = []
  for (const p of [provider, inactiveProvider]) {
    const room = await payload.create({
      collection: 'room-types',
      data: { provider: p.id, name: `${TAG} room ${p.id}`, capacity: 2, quantity: 1, weekdayPrice: 100000 },
    })
    roomSkus.push(`room:${room.id}`)
    roomIds.push(room.id)
  }
  const booking = await payload.create({
    collection: 'bookings',
    data: {
      status: 'requested',
      customerName: 'Guest',
      phone: '0911111111',
      total: 100000,
      items: [{ kind: 'room', provider: provider.id, roomType: roomIds[0], sku: roomSkus[0], startDay: '2027-01-01', endDay: '2027-01-02', quantity: 1, subtotal: 100000 }],
    },
  })
  bookingId = booking.id
}, 120_000)

afterAll(async () => {
  if (!payload) return
  await payload.delete({ collection: 'bookings', id: bookingId })
  await payload.delete({ collection: 'room-types', where: { name: { like: TAG } } })
  await deleteInventory(payload, roomSkus)
  await payload.delete({ collection: 'providers', where: { name: { like: TAG } } })
  await payload.delete({ collection: 'destinations', where: { slug: { like: TAG } } })
  await payload.delete({ collection: 'users', where: { email: { like: TAG } } })
}, 120_000)

describe('anonymous visitors', () => {
  it('cannot read private collections', async () => {
    for (const collection of ['bookings', 'deposits', 'commission-statements', 'users'] as const) {
      await expect(payload.find({ collection, ...asAnon })).rejects.toThrow(FORBIDDEN)
    }
  })

  it('cannot create bookings through the collection API', async () => {
    await expect(
      payload.create({
        collection: 'bookings',
        ...asAnon,
        data: { status: 'requested', customerName: 'x', phone: '1', total: 0, items: [] },
      }),
    ).rejects.toThrow(FORBIDDEN)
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
    await expect(payload.findByID({ collection: 'providers', id: inactiveProvider.id, ...asAnon })).rejects.toThrow(FORBIDDEN)
    const rooms = await payload.find({
      collection: 'room-types',
      where: { provider: { equals: inactiveProvider.id } },
      ...asAnon,
    })
    expect(rooms.totalDocs).toBe(0)
  })

  it('cannot filter or sort on hidden provider fields', async () => {
    for (const field of ['bank.accountNumber', 'commissionPercent', 'contact.phone']) {
      await expect(
        payload.find({ collection: 'providers', where: { [field]: { exists: true } }, ...asAnon }),
      ).rejects.toThrow(HIDDEN_PATH)
    }
    await expect(
      payload.find({ collection: 'room-types', where: { 'provider.bank.accountNumber': { exists: true } }, ...asAnon }),
    ).rejects.toThrow(HIDDEN_PATH)
  })

  it('cannot read or write inventory', async () => {
    await expect(payload.find({ collection: 'inventory', ...asAnon })).rejects.toThrow(FORBIDDEN)
    await expect(
      payload.create({ collection: 'inventory', data: { sku: 'room:0', day: '2027-01-01', total: 99, held: 0, sold: 0 }, ...asAnon }),
    ).rejects.toThrow(FORBIDDEN)
  })

  it('do not see inactive room types of an active provider', async () => {
    const hidden = await payload.create({
      collection: 'room-types',
      data: { provider: provider.id, name: `${TAG} hidden room`, capacity: 2, quantity: 1, weekdayPrice: 1, active: false },
    })
    roomSkus.push(`room:${hidden.id}`)
    const rooms = await payload.find({ collection: 'room-types', where: { id: { equals: hidden.id } }, ...asAnon })
    expect(rooms.totalDocs).toBe(0)
  })

  it('do not see draft posts', async () => {
    const post = await payload.create({
      collection: 'posts',
      draft: true,
      data: { title: `${TAG} draft`, slug: '', category: 'guide', _status: 'draft' },
    })
    const found = await payload.find({ collection: 'posts', where: { id: { equals: post.id } }, draft: true, ...asAnon })
    expect(found.totalDocs).toBe(0)
    await payload.delete({ collection: 'posts', id: post.id })
  })

  it('cannot upload media or create users', async () => {
    await expect(payload.create({ collection: 'media', data: { alt: 'x' }, ...asAnon })).rejects.toThrow(FORBIDDEN)
    await expect(
      payload.create({ collection: 'users', data: { email: `${TAG}-anon@example.com`, password: 'Anon-pass-123', role: 'staff' }, ...asAnon }),
    ).rejects.toThrow(FORBIDDEN)
  })
})

describe('staff', () => {
  const asStaff = () => ({ overrideAccess: false as const, user: { ...staff, collection: 'users' as const } })

  it('cannot create or delete users', async () => {
    await expect(
      payload.create({ collection: 'users', data: { email: `${TAG}-new@example.com`, password: 'New-pass-123', role: 'staff' }, ...asStaff() }),
    ).rejects.toThrow(FORBIDDEN)
    await expect(payload.delete({ collection: 'users', id: admin.id, ...asStaff() })).rejects.toThrow(FORBIDDEN)
  })

  it('cannot change another user', async () => {
    await expect(
      payload.update({ collection: 'users', id: admin.id, data: { email: `${TAG}-x@example.com` }, ...asStaff() }),
    ).rejects.toThrow(FORBIDDEN)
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

describe('public availability route', () => {
  const call = async (qs: string) => {
    const { GET } = await import('@/app/(public-api)/api/availability/rooms/route')
    const { NextRequest } = await import('next/server')
    return GET(new NextRequest(`http://localhost/api/availability/rooms?${qs}`))
  }
  const ids = () => roomSkus.slice(0, 2).map((s) => s.split(':')[1])
  const range = () => {
    const from = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
    const d = new Date(`${from}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() + 3)
    return { from, to: d.toISOString().slice(0, 10) }
  }

  it('returns price and units left only, and leaves out rooms of inactive providers', async () => {
    const { from, to } = range()
    const res = await call(`ids=${ids().join(',')}&from=${from}&to=${to}`)
    expect(res.status).toBe(200)
    const body = await res.json()
    const [activeId, inactiveId] = ids()
    expect(Object.keys(body.roomTypes)).toEqual([activeId])
    expect(body.roomTypes[inactiveId]).toBeUndefined()
    expect(body.roomTypes[activeId]).toHaveLength(3)
    for (const night of body.roomTypes[activeId]) {
      expect(Object.keys(night).sort()).toEqual(['available', 'day', 'kind', 'listPrice', 'price'])
    }
    expect(JSON.stringify(body)).not.toMatch(/held|sold|total/)
  })

  it('rejects bad ids and ranges', async () => {
    const { from, to } = range()
    for (const qs of [
      `ids=&from=${from}&to=${to}`,
      `ids=1;drop&from=${from}&to=${to}`,
      `ids=${Array.from({ length: 21 }, (_, i) => i + 1).join(',')}&from=${from}&to=${to}`,
      `ids=1&from=2020-01-01&to=2020-01-05`,
      `ids=1&from=${to}&to=${from}`,
      `ids=1&from=${from}&to=2099-01-01`,
      `ids=1&from=2027-02-30&to=2027-03-02`,
    ]) {
      expect((await call(qs)).status, qs).toBe(400)
    }
  })
})

describe('room stock stays private', () => {
  it('hides room quantity from anonymous visitors', async () => {
    const rooms = await payload.find({ collection: 'room-types', where: { provider: { equals: provider.id } }, ...asAnon })
    expect(rooms.docs.length).toBeGreaterThan(0)
    for (const r of rooms.docs) expect(r.quantity).toBeUndefined()
    await expect(
      payload.find({ collection: 'room-types', where: { quantity: { greater_than: 0 } }, ...asAnon }),
    ).rejects.toThrow(HIDDEN_PATH)
  })

  it('caps units left in the public route at 5', async () => {
    const big = await payload.create({
      collection: 'room-types',
      data: { provider: provider.id, name: `${TAG} big room`, capacity: 1, quantity: 9, weekdayPrice: 1000 },
    })
    roomSkus.push(`room:${big.id}`)
    const from = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
    const d = new Date(`${from}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() + 1)
    const { GET } = await import('@/app/(public-api)/api/availability/rooms/route')
    const { NextRequest } = await import('next/server')
    const res = await GET(new NextRequest(`http://localhost/api/availability/rooms?ids=${big.id}&from=${from}&to=${d.toISOString().slice(0, 10)}`))
    const body = await res.json()
    expect(body.roomTypes[String(big.id)][0].available).toBe(5)
  })
})

describe('bus routes stay private where needed', () => {
  let activeRoute: number
  let hiddenRoute: number
  const busSkus: string[] = []
  beforeAll(async () => {
    const dest = (await payload.find({ collection: 'destinations', where: { slug: { like: TAG } }, limit: 1 })).docs[0]
    const base = { type: 'bus_operator' as const, destination: dest.id, bank: { bankBin: '970436', accountNumber: '999', accountName: 'BUS OWNER' } }
    const op = await payload.create({ collection: 'providers', data: { ...base, name: `${TAG} bus active`, slug: '' } })
    const offOp = await payload.create({ collection: 'providers', data: { ...base, name: `${TAG} bus inactive`, slug: '', active: false } })
    const cabins = [{ kind: 'single' as const, seatsPerTrip: 9, personsPerCabin: 1, oneWayPrice: 1000 }]
    activeRoute = (await payload.create({ collection: 'bus-routes', data: { name: `${TAG} route`, operator: op.id, origin: 'A', destinationName: 'B', outboundDeparture: '21:00', returnDeparture: '20:00', cabins } })).id
    hiddenRoute = (await payload.create({ collection: 'bus-routes', data: { name: `${TAG} route off`, operator: offOp.id, origin: 'A', destinationName: 'B', outboundDeparture: '21:00', cabins } })).id
    for (const id of [activeRoute, hiddenRoute]) busSkus.push(`bus:${id}:single:outbound`, `bus:${id}:single:return`)
  }, 120_000)
  afterAll(async () => {
    await payload.delete({ collection: 'bus-routes', where: { name: { like: TAG } } })
    await deleteInventory(payload, busSkus)
  }, 120_000)

  it('hides seats per trip from anonymous visitors', async () => {
    const res = await payload.find({ collection: 'bus-routes', where: { id: { equals: activeRoute } }, ...asAnon })
    expect(res.docs).toHaveLength(1)
    for (const c of res.docs[0].cabins) expect(c.seatsPerTrip).toBeUndefined()
    await expect(payload.find({ collection: 'bus-routes', where: { 'cabins.seatsPerTrip': { greater_than: 0 } }, ...asAnon })).rejects.toThrow(HIDDEN_PATH)
  })

  it('public bus availability returns price and capped cabins only, without inactive operators', async () => {
    const from = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
    const d = new Date(`${from}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() + 2)
    const { GET } = await import('@/app/(public-api)/api/availability/bus/route')
    const { NextRequest } = await import('next/server')
    const res = await GET(new NextRequest(`http://localhost/api/availability/bus?ids=${activeRoute},${hiddenRoute}&direction=outbound&from=${from}&to=${d.toISOString().slice(0, 10)}`))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(Object.keys(body.routes)).toEqual([String(activeRoute)])
    const days = body.routes[String(activeRoute)].single
    expect(days).toHaveLength(2)
    for (const day of days) expect(Object.keys(day).sort()).toEqual(['available', 'day', 'price'])
    expect(days[0].available).toBe(5)
    expect(JSON.stringify(body)).not.toMatch(/held|sold|total|seatsPerTrip|bank|999/)
  })

  it('leaves out routes that do not run the asked direction', async () => {
    const oneWay = await payload.create({
      collection: 'bus-routes',
      data: { name: `${TAG} route one way`, operator: (await payload.findByID({ collection: 'bus-routes', id: activeRoute, depth: 0 })).operator as number, origin: 'A', destinationName: 'B', outboundDeparture: '08:00', cabins: [{ kind: 'single', seatsPerTrip: 3, personsPerCabin: 1, oneWayPrice: 1 }] },
    })
    busSkus.push(`bus:${oneWay.id}:single:outbound`, `bus:${oneWay.id}:single:return`)
    const from = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
    const d = new Date(`${from}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() + 1)
    const { GET } = await import('@/app/(public-api)/api/availability/bus/route')
    const { NextRequest } = await import('next/server')
    const body = await (await GET(new NextRequest(`http://localhost/api/availability/bus?ids=${oneWay.id}&direction=return&from=${from}&to=${d.toISOString().slice(0, 10)}`))).json()
    expect(body.routes).toEqual({})
    const ret = await payload.find({ collection: 'inventory', where: { sku: { equals: `bus:${oneWay.id}:single:return` } }, limit: 1 })
    expect(ret.docs[0]?.total).toBe(0)
  })

  it('rejects bad bus availability requests', async () => {
    const { GET } = await import('@/app/(public-api)/api/availability/bus/route')
    const { NextRequest } = await import('next/server')
    for (const qs of ['ids=1&direction=up&from=2027-01-01&to=2027-01-02', 'ids=x&direction=outbound&from=2027-01-01&to=2027-01-02', 'ids=1&direction=outbound&from=2020-01-01&to=2020-01-02']) {
      expect((await GET(new NextRequest(`http://localhost/api/availability/bus?${qs}`))).status, qs).toBe(400)
    }
  })
})

describe('guest booking routes keep other data private', () => {
  let code = ''
  let otherCode = ''
  let roomId = 0
  const sku = () => `room:${roomId}`
  const post = async (path: string, body: unknown, headers: Record<string, string> = {}) => {
    const { NextRequest } = await import('next/server')
    return new NextRequest(`http://localhost${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-real-ip': `10.0.0.${Math.floor(Math.random() * 250)}`, ...headers },
      body: JSON.stringify(body),
    })
  }
  const day = (n: number) => {
    const d = new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() + n)
    return d.toISOString().slice(0, 10)
  }
  const bookBody = (phone: string, n: number) => ({
    consent: true,
    locale: 'vi',
    name: 'Khách riêng tư',
    phone,
    email: 'guest@example.com',
    adults: 2,
    lines: [{ kind: 'room', roomTypeId: roomId, checkIn: day(n), checkOut: day(n + 1), quantity: 1 }],
  })

  beforeAll(async () => {
    roomId = (await payload.create({ collection: 'room-types', data: { provider: provider.id, name: `${TAG} room booking`, capacity: 2, quantity: 3, weekdayPrice: 300000, weekendPrice: 300000 } })).id
    roomSkus.push(sku())
    const { POST } = await import('@/app/(public-api)/api/book/route')
    const a = await POST(await post('/api/book', bookBody('0987 654 321', 5)))
    expect(a.status).toBe(201)
    code = (await a.json()).code
    const b = await POST(await post('/api/book', bookBody('0977000111', 6)))
    otherCode = (await b.json()).code
  }, 120_000)
  afterAll(async () => {
    const { run } = await import('@/lib/d1')
    await run(payload, `DELETE FROM "inventory_moves" WHERE "ref" IN (SELECT "hold_ref" FROM "bookings" WHERE "customer_name" = 'Khách riêng tư')`)
    await run(payload, `DELETE FROM "bookings" WHERE "customer_name" = 'Khách riêng tư'`)
  }, 120_000)

  it('the booking route answers with the new code and totals only', async () => {
    const { POST } = await import('@/app/(public-api)/api/book/route')
    const res = await POST(await post('/api/book', bookBody('0966000222', 7)))
    const body = await res.json()
    expect(Object.keys(body).sort()).toEqual(['code', 'depositTotal', 'ok', 'total'])
    const stored = (await payload.find({ collection: 'bookings', where: { code: { equals: body.code } }, limit: 1 })).docs[0]
    expect(stored.consentAt).toBeTruthy()
    expect(stored.consentVersion).toBeTruthy()
  })

  it('the booking route refuses non-JSON and cross-site posts, and prices sent by the client', async () => {
    const { POST } = await import('@/app/(public-api)/api/book/route')
    expect((await POST(await post('/api/book', bookBody('0966000333', 8), { 'content-type': 'text/plain' }))).status).toBe(415)
    expect((await POST(await post('/api/book', bookBody('0966000333', 8), { origin: 'https://evil.example' }))).status).toBe(403)
    const cheap = { ...bookBody('0966000444', 9), total: 1, lines: [{ ...bookBody('', 9).lines[0], subtotal: 1, price: 1 }] }
    const res = await POST(await post('/api/book', cheap))
    expect((await res.json()).total).toBe(300000)
  })

  it('anonymous REST create of bookings is still refused', async () => {
    await expect(
      payload.create({ collection: 'bookings', data: { status: 'requested', customerName: 'x', phone: '0900000000', total: 0, items: [{ kind: 'room', provider: provider.id, sku: 'room:1', startDay: '2027-01-01', quantity: 1, subtotal: 0 }] }, overrideAccess: false, user: null }),
    ).rejects.toThrow(FORBIDDEN)
  })

  it('lookup needs both the code and the matching phone, and answers the same for any mismatch', async () => {
    const { POST } = await import('@/app/(public-api)/api/booking/lookup/route')
    const wrongPhone = await POST(await post('/api/booking/lookup', { code, phone: '0977000111' }))
    const unknown = await POST(await post('/api/booking/lookup', { code: 'HG-HT-ZZZZZZ', phone: '0987654321' }))
    const malformed = await POST(await post('/api/booking/lookup', { code: { $ne: '' }, phone: '0987654321' }))
    for (const r of [wrongPhone, unknown, malformed]) {
      expect(r.status).toBe(404)
      expect(await r.json()).toEqual({ error: 'not_found' })
    }
    const ok = await POST(await post('/api/booking/lookup', { code: code.toLowerCase(), phone: '+84 987-654-321' }))
    expect(ok.status).toBe(200)
    const { booking } = await ok.json()
    expect(booking.code).toBe(code)
    expect(booking.deposits).toBeUndefined()
    expect(JSON.stringify(booking)).not.toMatch(/0987654321|guest@example|Khách riêng tư|commission|staffLog|970436|123456789|OWNER NAME|0900000000|otherCode/)
    expect(JSON.stringify(booking)).not.toContain(otherCode)
  })

  it('shows partner bank and VietQR only while the deposit is pending, only for partners in the booking', async () => {
    const b = (await payload.find({ collection: 'bookings', where: { code: { equals: code } }, limit: 1 })).docs[0]
    const { POST } = await import('@/app/(public-api)/api/booking/lookup/route')
    for (const status of ['confirmed_by_staff', 'deposit_pending', 'deposited'] as const) {
      await payload.update({ collection: 'bookings', id: b.id, data: { status } })
      const res = await POST(await post('/api/booking/lookup', { code, phone: '0987654321' }))
      const { booking } = await res.json()
      if (status !== 'deposit_pending') {
        expect(booking.deposits).toBeUndefined()
        expect(JSON.stringify(booking)).not.toMatch(/123456789|OWNER NAME/)
        continue
      }
      expect(booking.deposits).toHaveLength(1)
      const d = booking.deposits[0]
      expect(d).toMatchObject({ provider: provider.name, accountNumber: '123456789', accountName: 'OWNER NAME', amount: 150000, bankName: 'Vietcombank' })
      expect(d.qr).toMatch(/^data:image\/svg\+xml;base64,/)
      expect(JSON.stringify(booking)).not.toMatch(/0900000000|Owner|commission|999/)
    }
  })

  it('rate limits lookups per code', async () => {
    const { POST } = await import('@/app/(public-api)/api/booking/lookup/route')
    let last = 0
    const ip = { 'x-real-ip': '10.9.9.9' }
    for (let i = 0; i < 12; i++) last = (await POST(await post('/api/booking/lookup', { code: otherCode, phone: `09000000${10 + i}` }, ip))).status
    expect(last).toBe(429)
    // The owner, on another connection, can still look the booking up.
    expect((await POST(await post('/api/booking/lookup', { code: otherCode, phone: '0977000111' }, { 'x-real-ip': '10.9.9.10' }))).status).toBe(200)
  })
})

describe('Day 5 staff endpoints', () => {
  it('commission statement generate and CSV refuse anonymous callers', async () => {
    const endpoints = payload.collections['commission-statements'].config.endpoints || []
    for (const path of ['/generate', '/:id/csv']) {
      const e = endpoints.find((x) => x.path === path)
      expect(e, path).toBeDefined()
      const res = await e!.handler({ payload, user: null, json: async () => ({ month: '2027-01' }), routeParams: { id: '1' } } as never)
      expect(res.status, path).toBe(403)
    }
  })

  it('the cron route refuses calls without CRON_SECRET', async () => {
    const { GET } = await import('@/app/(public-api)/api/cron/route')
    const { NextRequest } = await import('next/server')
    const prev = process.env.CRON_SECRET
    process.env.CRON_SECRET = 'a-long-enough-test-secret'
    try {
      expect((await GET(new NextRequest('http://localhost/api/cron'))).status).toBe(401)
      expect((await GET(new NextRequest('http://localhost/api/cron', { headers: { authorization: 'Bearer wrong-secret-of-length' } }))).status).toBe(401)
    } finally {
      if (prev === undefined) delete process.env.CRON_SECRET
      else process.env.CRON_SECRET = prev
    }
  })
})

describe('Day 6 guides', () => {
  it('anonymous visitors never read draft guides, even when asking for drafts', async () => {
    const slug = `${TAG}-draft-guide`
    await payload.create({ collection: 'posts', data: { title: 'Nháp', slug, category: 'guide', _status: 'draft' } })
    try {
      for (const draft of [false, true]) {
        const r = await payload.find({ collection: 'posts', where: { slug: { equals: slug } }, overrideAccess: false, draft })
        expect(r.docs, `draft=${draft}`).toHaveLength(0)
      }
    } finally {
      await payload.delete({ collection: 'posts', where: { slug: { equals: slug } } })
    }
  })

  it('a newer unpublished draft of a published guide stays hidden', async () => {
    const slug = `${TAG}-live-guide`
    const p = await payload.create({ collection: 'posts', data: { title: 'Bản công khai', slug, category: 'guide', _status: 'published' } })
    await payload.update({ collection: 'posts', id: p.id, data: { title: 'Bản nháp bí mật' }, draft: true })
    try {
      const pub = await payload.find({ collection: 'posts', where: { slug: { equals: slug } }, overrideAccess: false })
      expect(pub.docs.map((d) => d.title)).toEqual(['Bản công khai'])
      expect((await payload.findByID({ collection: 'posts', id: p.id, overrideAccess: false })).title).toBe('Bản công khai')
      // Asking for drafts never returns the unpublished text (Payload returns nothing or the published version).
      const drafts = await payload.find({ collection: 'posts', where: { slug: { equals: slug } }, overrideAccess: false, draft: true })
      expect(JSON.stringify(drafts.docs)).not.toContain('bí mật')
      const byId = await payload.findByID({ collection: 'posts', id: p.id, overrideAccess: false, draft: true }).catch(() => null)
      expect(JSON.stringify(byId)).not.toContain('bí mật')
      await expect(payload.findVersions({ collection: 'posts', overrideAccess: false })).rejects.toThrow()
    } finally {
      await payload.delete({ collection: 'posts', where: { slug: { equals: slug } } })
    }
  })
})
