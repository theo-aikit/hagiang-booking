/**
 * Launch blockers: rate limits and caps on the HTTP API (issue #2), GraphQL off, guest data
 * anonymised after its retention period (issue #9). Runs against DATABASE_URL (migrated).
 */
import { getPayload, type Payload } from 'payload'
import config from '@/payload.config'
import { sql } from '@payloadcms/db-postgres'
import { REST_GET, REST_POST } from '@payloadcms/next/routes'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { PUBLIC_MAX_LIMIT } from '@/lib/apiGuard'
import { createBooking } from '@/lib/booking'
import { addDays, todayVN } from '@/lib/days'
import { txFor } from '@/lib/holds'
import { LIMITS } from '@/lib/rateLimit'
import { ANONYMISED, RETENTION_DAYS, anonymiseExpiredGuestData } from '@/lib/retention'

const TAG = `launch-${Date.now()}`
const NAME = `Khách ${TAG}`
let payload: Payload
let providerId: number
let roomId: number
const today = todayVN()
// Each test run uses its own fake client IPs so counters from earlier runs do not interfere.
let ipSeq = 0
const freshIp = () => `198.51.${Date.now() % 250}.${(ipSeq++ % 250) + 1}`

const rest = (method: 'GET' | 'POST', path: string, ip: string, body?: unknown) => {
  const url = `http://localhost:3000/api/${path}`
  const req = new Request(url, {
    method,
    headers: { 'x-real-ip': ip, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const slug = new URL(url).pathname.replace(/^\/api\//, '').split('/')
  const handler = method === 'GET' ? REST_GET(config) : REST_POST(config)
  return handler(req, { params: Promise.resolve({ slug }) })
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
  const tx = await txFor(payload)
  await tx.execute(sql`DELETE FROM "bookings" WHERE "id" IN (SELECT "_parent_id" FROM "bookings_items" WHERE "sku" = ${`room:${roomId}`})`)
  await payload.delete({ collection: 'room-types', where: { name: { like: TAG } } })
  await payload.delete({ collection: 'inventory', where: { sku: { equals: `room:${roomId}` } } })
  await payload.delete({ collection: 'providers', where: { name: { like: TAG } } })
  await payload.delete({ collection: 'destinations', where: { slug: { like: TAG } } })
}, 120_000)

describe('HTTP API guard (issue #2)', () => {
  it('rate limits staff login per IP, before the password is checked', async () => {
    const ip = freshIp()
    const statuses: number[] = []
    for (let i = 0; i < LIMITS.loginIp.max + 2; i++) {
      statuses.push((await rest('POST', 'users/login', ip, { email: `${TAG}@example.com`, password: 'wrong-password' })).status)
    }
    expect(statuses.slice(0, LIMITS.loginIp.max).every((s) => s === 401)).toBe(true)
    expect(statuses.slice(LIMITS.loginIp.max)).toEqual([429, 429])
    // Another IP is not affected.
    expect((await rest('POST', 'users/login', freshIp(), { email: `${TAG}@example.com`, password: 'wrong-password' })).status).toBe(401)
  })

  it('rate limits forgot-password per IP', async () => {
    const ip = freshIp()
    const statuses: number[] = []
    for (let i = 0; i < LIMITS.forgotPasswordIp.max + 1; i++) {
      statuses.push((await rest('POST', 'users/forgot-password', ip, { email: `${TAG}-nobody@example.com` })).status)
    }
    expect(statuses.at(-1)).toBe(429)
    expect(statuses.slice(0, -1).every((s) => s === 200)).toBe(true)
  })

  it('caps limit, pagination=false and depth for anonymous reads', async () => {
    const ip = freshIp()
    const big = await rest('GET', `room-types?limit=100000&depth=10`, ip)
    expect(big.status).toBe(200)
    const body = (await big.json()) as { limit: number }
    expect(body.limit).toBe(PUBLIC_MAX_LIMIT)

    const all = await rest('GET', `room-types?pagination=false`, ip)
    const allBody = (await all.json()) as { limit: number; hasNextPage?: boolean }
    expect(allBody.limit).toBe(PUBLIC_MAX_LIMIT)

    // depth=0 still works (the cap only lowers depth).
    const one = await rest('GET', `room-types/${roomId}?depth=0`, ip)
    expect(one.status).toBe(200)
    expect(typeof ((await one.json()) as { provider?: unknown }).provider).toBe('number')
  })

  it('rate limits anonymous reads per IP', async () => {
    const ip = freshIp()
    const tx = await txFor(payload)
    // Fast-forward the counter instead of making 300 calls.
    const { createHash } = await import('node:crypto')
    const key = `${LIMITS.publicApiIp.name}:${createHash('sha256').update(`${process.env.PAYLOAD_SECRET ?? ''}:${LIMITS.publicApiIp.name}:${ip}`).digest('hex')}`
    const windowStart = new Date(Math.floor(Date.now() / 1000 / LIMITS.publicApiIp.windowSeconds) * LIMITS.publicApiIp.windowSeconds * 1000)
    await tx.execute(sql`INSERT INTO "rate_limits" ("key", "window_start", "count") VALUES (${key}, ${windowStart.toISOString()}, ${LIMITS.publicApiIp.max})`)
    expect((await rest('GET', 'destinations?limit=1', ip)).status).toBe(429)
    expect((await rest('GET', 'destinations?limit=1', freshIp())).status).toBe(200)
  })

  it('GraphQL is turned off', async () => {
    const { POST } = await import('@/app/(payload)/api/graphql/route')
    const res = await POST(new Request('http://localhost:3000/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ Bookings { docs { id } } }' }) }))
    expect(res.status).toBe(404)
  })

  it('the Local API (used by the site) is not capped', async () => {
    const res = await payload.find({ collection: 'destinations', limit: PUBLIC_MAX_LIMIT + 10, depth: 0 })
    expect(res.limit).toBe(PUBLIC_MAX_LIMIT + 10)
  })
})

describe('guest data retention (issue #9)', () => {
  const book = async (offset: number) => {
    const r = await createBooking(payload, {
      locale: 'vi',
      name: NAME,
      phone: `0944${String(Date.now() % 1e4).padStart(4, '0')}${String(ipSeq++ % 100).padStart(2, '0')}`,
      email: 'guest@example.com',
      zalo: '0900000000',
      note: 'Phòng tầng trệt giúp mình',
      adults: 2,
      children: 0,
      lines: [{ kind: 'room', roomTypeId: roomId, checkIn: addDays(today, offset), checkOut: addDays(today, offset + 1), quantity: 1 }],
    })
    if (!r.ok) throw new Error(r.error)
    return (await payload.find({ collection: 'bookings', where: { code: { equals: r.code } }, limit: 1 })).docs[0]
  }

  it('anonymises finished bookings past retention and keeps codes, amounts and the status log', async () => {
    const expired = await book(5)
    const completed = await book(6)
    const completed2 = await book(7)
    const open = await book(8)
    await payload.update({ collection: 'bookings', id: expired.id, data: { status: 'expired' } })
    for (const id of [completed.id, completed2.id]) {
      for (const status of ['confirmed_by_staff', 'deposit_pending', 'deposited', 'completed'] as const) {
        await payload.update({ collection: 'bookings', id, data: { status } })
      }
    }
    await payload.update({ collection: 'bookings', id: completed.id, data: { addNote: 'Khách tên Lan, gọi 0912345678' } })

    // Pretend time has passed: run as of a day well after each retention period for the trip day.
    const unpaidCutoff = addDays(addDays(today, 6), RETENTION_DAYS.unpaid + 1)
    expect(await anonymiseExpiredGuestData(payload, unpaidCutoff)).toBeGreaterThanOrEqual(1)
    const e = await payload.findByID({ collection: 'bookings', id: expired.id })
    expect([e.customerName, e.phone, e.email, e.zalo, e.customerNote]).toEqual([ANONYMISED, '', null, null, null])
    expect(e.code).toBe(expired.code)
    expect(e.total).toBe(expired.total)
    // Completed bookings are kept longer.
    expect((await payload.findByID({ collection: 'bookings', id: completed.id })).customerName).toBe(NAME)

    const paidCutoff = addDays(addDays(today, 8), RETENTION_DAYS.paid + 1)
    await anonymiseExpiredGuestData(payload, paidCutoff)
    const c = await payload.findByID({ collection: 'bookings', id: completed.id })
    expect(c.customerName).toBe(ANONYMISED)
    const notes = (c.staffLog ?? []).map((l) => l.note)
    expect(notes).toContain(ANONYMISED)
    expect(notes.join('\n')).not.toMatch(/0912345678/)
    expect(notes.some((n) => /Đã cọc → Hoàn thành \(/.test(n))).toBe(true)
    expect((await payload.findByID({ collection: 'bookings', id: completed2.id })).customerName).toBe(ANONYMISED)
    // Bookings still open are never touched, however old.
    expect((await payload.findByID({ collection: 'bookings', id: open.id })).customerName).toBe(NAME)

    // Idempotent.
    const before = await anonymiseExpiredGuestData(payload, paidCutoff)
    expect(before).toBe(0)
  })
})
