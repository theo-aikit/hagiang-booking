/**
 * Day 7 (issue #45): a full combo booking through the real site and HTTP API.
 * Guest: round-trip bus + 2 nights at one homestay + 1 night at another, sent from the cart.
 * Staff (REST, logged in): confirm, ask for the deposit; the guest sees VietQR per partner;
 * staff record the deposit and units move from held to sold. A second request that is never paid
 * is expired by the cron and its units are released.
 * Uses the seeded "[Mẫu]" demo data (pnpm seed). Runs in every Playwright project (desktop and phones).
 */
import { expect, request as pwRequest, test, type APIRequestContext, type Page } from '@playwright/test'
import { getPayload } from 'payload'
import { sql } from '@payloadcms/db-postgres'
import config from '../../src/payload.config.js'
import { addDays, todayVN } from '../../src/lib/days.js'
import { txFor } from '../../src/lib/holds.js'
import { seedTestUser, testUser } from '../helpers/seedUser'

const BASE = 'http://localhost:3000'

type Fixtures = { routeId: number; homestays: { slug: string; name: string }[] }
let fx: Fixtures
let staff: APIRequestContext

// A different day each run, so repeated local runs on the same DB do not sell out the seeded cabins.
const runDay = (base: number) => addDays(todayVN(), base + Math.floor(Math.random() * 60))
const phone = () => `09${String(Date.now()).slice(-8)}`

test.beforeAll(async () => {
  const payload = await getPayload({ config })
  // Booking requests are rate limited per IP (10/hour) and every local request shares one IP.
  await (await txFor(payload)).execute(sql`DELETE FROM "rate_limits"`)
  const route = (await payload.find({ collection: 'bus-routes', where: { name: { like: '[Mẫu]' } }, sort: 'id', limit: 1, depth: 0 })).docs[0]
  const providers = await payload.find({
    collection: 'providers',
    where: { and: [{ type: { equals: 'homestay' } }, { isDemo: { equals: true } }] },
    sort: 'id',
    limit: 2,
    depth: 0,
  })
  const homestays = []
  for (const p of providers.docs) homestays.push({ slug: p.slug as string, name: p.name })
  expect(route, 'run pnpm seed first').toBeTruthy()
  expect(homestays).toHaveLength(2)
  fx = { routeId: route.id, homestays }

  await seedTestUser()
  const anon = await pwRequest.newContext({ baseURL: BASE })
  const login = await anon.post('/api/users/login', { data: testUser })
  expect(login.ok()).toBe(true)
  const { token } = (await login.json()) as { token: string }
  staff = await pwRequest.newContext({ baseURL: BASE, extraHTTPHeaders: { Authorization: `JWT ${token}` } })
})

test.afterAll(async () => {
  await staff?.dispose()
})

// The security headers (issue #9) must not break the site: any CSP violation fails the test.
let cspErrors: string[] = []
test.beforeEach(async ({ page }) => {
  cspErrors = []
  page.on('console', (m) => {
    if (m.type() === 'error' && /Content Security Policy|Content-Security-Policy/i.test(m.text())) cspErrors.push(m.text())
  })
})
test.afterEach(() => {
  expect(cspErrors, 'CSP violations').toEqual([])
})

const bookingByCode = async (code: string) => {
  const res = await staff.get(`/api/bookings?where[code][equals]=${encodeURIComponent(code)}&depth=0`)
  expect(res.ok()).toBe(true)
  type Item = { kind: 'room' | 'bus'; sku: string; quantity: number; startDay: string; endDay?: string | null; fareType?: string | null }
  return ((await res.json()) as { docs: { id: number; status: string; inventoryState: string; items: Item[] }[] }).docs[0]
}

const setStatus = async (id: number, status: string) => {
  const res = await staff.patch(`/api/bookings/${id}`, { data: { status } })
  expect(res.ok(), `${status}: ${await res.text()}`).toBe(true)
}

const inventory = async (sku: string, day: string) => {
  const res = await staff.get(`/api/inventory?where[sku][equals]=${encodeURIComponent(sku)}&where[day][equals]=${day}&depth=0`)
  return ((await res.json()) as { docs: { held: number; sold: number }[] }).docs[0]
}

const addFirst = async (page: Page, path: string, addLabel: RegExp) => {
  await page.goto(`${BASE}${path}`)
  await page.getByRole('button', { name: addLabel }).first().click()
  await expect(page.getByRole('status').filter({ hasText: /Đã thêm|Added/ }).first()).toBeVisible()
}

/** Fills the cart form and sends it; returns the booking code from the thank-you screen. */
const sendCart = async (page: Page, guestPhone: string) => {
  await page.goto(`${BASE}/gio-hang`)
  await page.locator('#name').fill('Khách E2E')
  await page.locator('#phone').fill(guestPhone)
  await page.locator('input[name="consent"]').check()
  await page.getByRole('button', { name: 'Gửi yêu cầu đặt chỗ' }).click()
  await expect(page.getByRole('heading', { name: 'Đã gửi yêu cầu' })).toBeVisible({ timeout: 30_000 })
  const code = (await page.locator('[aria-labelledby="thanks-title"] .font-mono').first().textContent())?.trim()
  expect(code).toMatch(/^HG-/)
  return code as string
}

test('combo: round-trip bus + 3 nights in 2 homestays, staff confirm, VietQR, deposit sells the units', async ({ page }) => {
  test.setTimeout(180_000)
  const out = runDay(20)
  const back = addDays(out, 4)
  const [a, b] = fx.homestays
  const add = /Thêm vào giỏ|Add to cart/

  await addFirst(page, `/xe-khach/${fx.routeId}?trip=round_trip&day=${out}&ret=${back}&n=2`, add)
  await addFirst(page, `/homestay/${a.slug}?checkIn=${addDays(out, 1)}&checkOut=${addDays(out, 3)}`, add)
  await addFirst(page, `/homestay/${b.slug}?checkIn=${addDays(out, 3)}&checkOut=${back}`, add)

  const guestPhone = phone()
  const code = await sendCart(page, guestPhone)
  const booking = await bookingByCode(code)
  expect(booking.status).toBe('requested')
  expect(booking.inventoryState).toBe('held')
  expect(booking.items.map((i) => i.kind).sort()).toEqual(['bus', 'room', 'room'])
  const roomLine = booking.items.find((i) => i.kind === 'room' && i.startDay === addDays(out, 1))!
  const busLine = booking.items.find((i) => i.kind === 'bus')!
  expect([busLine.fareType, busLine.startDay, busLine.endDay]).toEqual(['round_trip', out, back])
  expect((await inventory(roomLine.sku, roomLine.startDay)).held).toBeGreaterThanOrEqual(1)

  // Before staff confirm, the lookup shows no bank details.
  await page.goto(`${BASE}/tra-cuu?code=${code}`)
  await page.locator('#phone').fill(guestPhone)
  await page.locator('form button[type="submit"]').click()
  await expect(page.getByText(code).first()).toBeVisible()
  await expect(page.getByRole('img', { name: /VietQR/ })).toHaveCount(0)

  await setStatus(booking.id, 'confirmed_by_staff')
  await setStatus(booking.id, 'deposit_pending')

  await page.reload()
  await page.locator('#phone').fill(guestPhone)
  await page.locator('form button[type="submit"]').click()
  // One QR per partner: the bus operator and the two homestays.
  await expect(page.getByRole('img', { name: /VietQR/ })).toHaveCount(3)

  const returnSku = busLine.sku.replace(/:outbound$/, ':return')
  const before = {
    room: await inventory(roomLine.sku, roomLine.startDay),
    out: await inventory(busLine.sku, out),
    back: await inventory(returnSku, back),
  }
  await setStatus(booking.id, 'deposited')
  const after = await bookingByCode(code)
  expect(after.inventoryState).toBe('sold')
  const room = await inventory(roomLine.sku, roomLine.startDay)
  expect([room.held, room.sold]).toEqual([before.room.held - roomLine.quantity, before.room.sold + roomLine.quantity])
  // A round trip sells both directions.
  expect((await inventory(busLine.sku, out)).sold).toBe(before.out.sold + busLine.quantity)
  expect((await inventory(returnSku, back)).sold).toBe(before.back.sold + busLine.quantity)
})

test('an unpaid request expires through the cron and releases its units', async ({ page }) => {
  test.setTimeout(120_000)
  const [a] = fx.homestays
  const day = runDay(90)
  await addFirst(page, `/homestay/${a.slug}?checkIn=${day}&checkOut=${addDays(day, 1)}`, /Thêm vào giỏ|Add to cart/)
  const code = await sendCart(page, phone())
  const booking = await bookingByCode(code)
  const line = booking.items[0]
  const heldBefore = (await inventory(line.sku, day)).held

  const past = new Date(Date.now() - 60_000).toISOString()
  expect((await staff.patch(`/api/bookings/${booking.id}`, { data: { holdExpiresAt: past } })).ok()).toBe(true)

  const anon = await pwRequest.newContext({ baseURL: BASE })
  expect((await anon.get('/api/cron')).status()).toBe(401)
  const cron = await anon.get('/api/cron', { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } })
  expect(cron.ok(), 'CRON_SECRET must be set for the server and the test').toBe(true)
  expect(((await cron.json()) as { expired: string[] }).expired).toContain(code)
  await anon.dispose()

  const after = await bookingByCode(code)
  expect([after.status, after.inventoryState]).toEqual(['expired', 'released'])
  expect((await inventory(line.sku, day)).held).toBe(heldBefore - 1)
})
