import type { Payload } from 'payload'
import type { Provider } from '@/payload-types'
import { cabinFare, cabinsNeeded, isCabinKind, type TripType } from './bus'
import { publicBusRoutes, runsDirection } from './busAvailability'
import { addDays, nightsBetween, todayVN } from './days'
import { lineHolds, mergeHolds, moveInventory, newHoldRef, takeHolds } from './holds'
import { run } from './d1'
import { INVENTORY_WINDOW_DAYS } from './inventory'
import { holidaySet } from './availability'
import { afterResponse, sendGuestEmail, sendTelegram, telegramText } from './notify'
import { normalizePhone } from './phone'
import { quoteStay, type InventoryDay } from './pricing'
import { busSku, roomSku, type Direction } from './sku'
import { isValidDay } from './validate'

/** Limits on one booking request. */
export const BOOKING_LIMITS = {
  lines: 8,
  nightsPerLine: 14,
  roomsPerLine: 5,
  personsPerBusLine: 20,
  adults: 30,
  children: 20,
  name: 100,
  note: 1000,
  email: 254,
  zalo: 40,
  pickup: 200,
  /** Units of one sku on one day in one request (after merging lines). */
  unitsPerSkuDay: 10,
  /** Unit-days (room-nights plus cabin-legs) in one request. */
  unitDays: 60,
  /** Unconfirmed requests per phone number at a time. */
  openPerPhone: 3,
} as const

/** Shown and stored with each request, so we know which wording the guest agreed to. */
/** Bump when the consent text or the privacy policy (src/site/privacyText.ts) changes. */
export const CONSENT_VERSION = 'pdpl91-2026-12-11'

/** Unpaid requests hold their units this long; the Day 5 cron expires them. */
export const HOLD_HOURS = 24

export type RoomLineInput = { kind: 'room'; roomTypeId: number; checkIn: string; checkOut: string; quantity: number }
export type BusLineInput = {
  kind: 'bus'
  routeId: number
  cabinKind: string
  trip: TripType
  /** One-way direction; a round trip always goes outbound first. */
  direction: Direction
  day: string
  returnDay?: string
  persons: number
  pickupPoint?: string
}
export type LineInput = RoomLineInput | BusLineInput

export type BookingInput = {
  locale: 'vi' | 'en'
  name: string
  phone: string
  email?: string
  zalo?: string
  adults: number
  children: number
  note?: string
  lines: LineInput[]
}

export type ParseResult = { ok: true; input: BookingInput } | { ok: false; error: string; line?: number }

const str = (v: unknown, max: number): string | undefined | null => {
  if (v === undefined || v === null || v === '') return undefined
  if (typeof v !== 'string') return null
  const s = v.trim().replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
  return s.length > max ? null : s || undefined
}
const int = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Validate the public booking request. Everything priced or held is re-derived on the server. */
export const parseBookingRequest = (body: unknown, today = todayVN()): ParseResult => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'invalid_body' }
  const b = body as Record<string, unknown>
  if (b.consent !== true) return { ok: false, error: 'consent_required' }
  const locale = b.locale === 'en' ? 'en' : 'vi'
  const name = str(b.name, BOOKING_LIMITS.name)
  if (!name) return { ok: false, error: 'invalid_name' }
  const phone = normalizePhone(b.phone)
  if (!phone) return { ok: false, error: 'invalid_phone' }
  const email = str(b.email, BOOKING_LIMITS.email)
  if (email === null || (email && !EMAIL_RE.test(email))) return { ok: false, error: 'invalid_email' }
  const zalo = str(b.zalo, BOOKING_LIMITS.zalo)
  if (zalo === null) return { ok: false, error: 'invalid_zalo' }
  const note = str(b.note, BOOKING_LIMITS.note)
  if (note === null) return { ok: false, error: 'invalid_note' }
  const adults = int(b.adults, 1, BOOKING_LIMITS.adults)
  const children = b.children === undefined ? 0 : int(b.children, 0, BOOKING_LIMITS.children)
  if (adults === null || children === null) return { ok: false, error: 'invalid_guests' }
  if (!Array.isArray(b.lines) || !b.lines.length || b.lines.length > BOOKING_LIMITS.lines) return { ok: false, error: 'invalid_lines' }

  const last = addDays(today, INVENTORY_WINDOW_DAYS)
  const lines: LineInput[] = []
  for (const [i, raw] of (b.lines as unknown[]).entries()) {
    const bad = (error: string): ParseResult => ({ ok: false, error, line: i })
    if (!raw || typeof raw !== 'object') return bad('invalid_line')
    const l = raw as Record<string, unknown>
    if (l.kind === 'room') {
      const roomTypeId = int(l.roomTypeId, 1, Number.MAX_SAFE_INTEGER)
      const quantity = int(l.quantity, 1, BOOKING_LIMITS.roomsPerLine)
      if (roomTypeId === null || quantity === null) return bad('invalid_line')
      if (!isValidDay(l.checkIn) || !isValidDay(l.checkOut)) return bad('invalid_dates')
      if (l.checkIn < today || l.checkOut <= l.checkIn || l.checkOut > last) return bad('invalid_dates')
      if (nightsBetween(l.checkIn, l.checkOut).length > BOOKING_LIMITS.nightsPerLine) return bad('too_many_nights')
      lines.push({ kind: 'room', roomTypeId, checkIn: l.checkIn, checkOut: l.checkOut, quantity })
    } else if (l.kind === 'bus') {
      const routeId = int(l.routeId, 1, Number.MAX_SAFE_INTEGER)
      const persons = int(l.persons, 1, BOOKING_LIMITS.personsPerBusLine)
      if (routeId === null || persons === null || !isCabinKind(l.cabinKind)) return bad('invalid_line')
      const trip: TripType = l.trip === 'round_trip' ? 'round_trip' : l.trip === 'one_way' ? 'one_way' : (null as never)
      if (!trip) return bad('invalid_line')
      const direction: Direction = trip === 'round_trip' ? 'outbound' : l.direction === 'return' ? 'return' : 'outbound'
      if (trip === 'one_way' && l.direction !== 'outbound' && l.direction !== 'return') return bad('invalid_line')
      if (!isValidDay(l.day) || l.day < today || l.day >= last) return bad('invalid_dates')
      let returnDay: string | undefined
      if (trip === 'round_trip') {
        if (!isValidDay(l.returnDay) || l.returnDay <= l.day || l.returnDay >= last) return bad('invalid_dates')
        returnDay = l.returnDay
      }
      const pickupPoint = str(l.pickupPoint, BOOKING_LIMITS.pickup)
      if (pickupPoint === null) return bad('invalid_line')
      lines.push({ kind: 'bus', routeId, cabinKind: l.cabinKind, trip, direction, day: l.day, returnDay, persons, pickupPoint })
    } else return bad('invalid_line')
  }
  return { ok: true, input: { locale, name, phone, email, zalo, adults, children, note, lines } }
}

/** Deposit for one line, rounded to the nearest 1,000 VND. */
export const lineDeposit = (subtotal: number, depositPercent: number | null | undefined): number =>
  Math.round((subtotal * Math.min(100, Math.max(0, depositPercent ?? 0))) / 100 / 1000) * 1000

type PricedLine = {
  kind: 'room' | 'bus'
  provider: number
  roomType?: number
  busRoute?: number
  sku: string
  startDay: string
  endDay?: string
  quantity: number
  cabinKind?: string
  fareType?: TripType
  pickupPoint?: string
  label: string
  subtotal: number
  deposit: number
  commissionPercent: number | null
}

export type BookingResult =
  | { ok: true; code: string; total: number; depositTotal: number }
  | { ok: false; error: 'unavailable' | 'not_found' | 'no_service'; line: number }
  | { ok: false; error: 'too_many_units' | 'too_many_open'; line?: undefined }

type ProviderTerms = Pick<Provider, 'id' | 'name' | 'depositPercent' | 'commissionPercent' | 'active'>

const providerTerms = async (payload: Payload, ids: number[]): Promise<Map<number, ProviderTerms>> => {
  if (!ids.length) return new Map()
  const res = await payload.find({
    collection: 'providers',
    where: { and: [{ id: { in: ids } }, { active: { equals: true } }] },
    overrideAccess: true,
    pagination: false,
    depth: 0,
    select: { name: true, depositPercent: true, commissionPercent: true, active: true },
  })
  return new Map(res.docs.map((p) => [p.id, p as ProviderTerms]))
}

/** Price every line from the database (never from the client). */
const priceLines = async (payload: Payload, input: BookingInput): Promise<{ ok: true; lines: PricedLine[] } | { ok: false; error: 'not_found' | 'no_service' | 'unavailable'; line: number }> => {
  const roomIds = [...new Set(input.lines.flatMap((l) => (l.kind === 'room' ? [l.roomTypeId] : [])))]
  const routeIds = [...new Set(input.lines.flatMap((l) => (l.kind === 'bus' ? [l.routeId] : [])))]
  const [rooms, routes] = await Promise.all([
    roomIds.length
      ? payload.find({ collection: 'room-types', where: { id: { in: roomIds } }, overrideAccess: false, pagination: false, depth: 0, locale: input.locale })
      : Promise.resolve({ docs: [] }),
    routeIds.length ? publicBusRoutes(payload, { ids: routeIds, locale: input.locale }) : Promise.resolve([]),
  ])
  const roomById = new Map(rooms.docs.map((r) => [r.id, r]))
  const routeById = new Map(routes.map((r) => [r.id, r]))
  const providerIds = [
    ...rooms.docs.map((r) => (typeof r.provider === 'object' ? r.provider.id : r.provider)),
    ...routes.map((r) => r.operator.id),
  ]
  const terms = await providerTerms(payload, [...new Set(providerIds)])

  // Room prices need the holiday list and per-day inventory (priceOverride, closed, stock).
  const roomLines = input.lines.filter((l): l is RoomLineInput => l.kind === 'room')
  let holidays = new Set<string>()
  const inv = new Map<string, Map<string, InventoryDay>>()
  if (roomLines.length) {
    const from = roomLines.map((l) => l.checkIn).sort()[0]
    const to = roomLines.map((l) => l.checkOut).sort().at(-1)!
    holidays = await holidaySet(payload, from, to)
    const rows = await payload.find({
      collection: 'inventory',
      where: { and: [{ sku: { in: roomIds.map(roomSku) } }, { day: { greater_than_equal: from } }, { day: { less_than: to } }] },
      overrideAccess: true,
      pagination: false,
      depth: 0,
      select: { sku: true, day: true, total: true, held: true, sold: true, closed: true, priceOverride: true },
    })
    for (const r of rows.docs) {
      if (!inv.has(r.sku)) inv.set(r.sku, new Map())
      inv.get(r.sku)!.set(r.day, r)
    }
  }

  const out: PricedLine[] = []
  for (const [i, l] of input.lines.entries()) {
    if (l.kind === 'room') {
      const room = roomById.get(l.roomTypeId)
      const providerId = room ? (typeof room.provider === 'object' ? room.provider.id : room.provider) : undefined
      const p = providerId !== undefined ? terms.get(providerId) : undefined
      if (!room || !p) return { ok: false, error: 'not_found', line: i }
      const q = quoteStay(room, l.checkIn, l.checkOut, l.quantity, holidays, inv.get(roomSku(room.id)) ?? new Map())
      if (!q.bookable) return { ok: false, error: 'unavailable', line: i }
      out.push({
        kind: 'room',
        provider: p.id,
        roomType: room.id,
        sku: roomSku(room.id),
        startDay: l.checkIn,
        endDay: l.checkOut,
        quantity: l.quantity,
        label: `${p.name} · ${room.name}`,
        subtotal: q.total,
        deposit: lineDeposit(q.total, p.depositPercent),
        commissionPercent: p.commissionPercent ?? null,
      })
    } else {
      const route = routeById.get(l.routeId)
      const cabin = route?.cabins.find((c) => c.kind === l.cabinKind)
      const p = route ? terms.get(route.operator.id) : undefined
      if (!route || !cabin || !p) return { ok: false, error: 'not_found', line: i }
      const legs: Direction[] = l.trip === 'round_trip' ? ['outbound', 'return'] : [l.direction]
      if (!legs.every((d) => runsDirection(route, d))) return { ok: false, error: 'no_service', line: i }
      if (l.pickupPoint && !(route.pickupPoints ?? []).some((pp) => pp.address === l.pickupPoint))
        return { ok: false, error: 'not_found', line: i }
      const cabins = cabinsNeeded(l.persons, cabin.personsPerCabin)
      const subtotal = cabinFare(cabin, l.trip) * cabins
      out.push({
        kind: 'bus',
        provider: p.id,
        busRoute: route.id,
        // Round trips use the outbound sku; the return leg is derived (see lineHolds).
        sku: busSku(route.id, cabin.kind, l.trip === 'round_trip' ? 'outbound' : l.direction),
        startDay: l.day,
        endDay: l.returnDay,
        quantity: cabins,
        cabinKind: cabin.kind,
        fareType: l.trip,
        pickupPoint: l.pickupPoint,
        label: `${p.name} · ${route.name} · ${l.persons} ${input.locale === 'vi' ? 'người' : l.persons === 1 ? 'person' : 'people'}`,
        subtotal,
        deposit: lineDeposit(subtotal, p.depositPercent),
        commissionPercent: p.commissionPercent ?? null,
      })
    }
  }
  return { ok: true, lines: out }
}

/**
 * Create a booking request: price on the server, then hold every unit-day and create the
 * booking in one transaction. If any unit is gone the whole request is rolled back.
 */
export const createBooking = async (payload: Payload, input: BookingInput, now = new Date()): Promise<BookingResult> => {
  // Several open requests from one phone usually means someone is tying up stock.
  const open = await payload.count({
    collection: 'bookings',
    where: { and: [{ phone: { equals: input.phone } }, { status: { in: ['requested', 'confirmed_by_staff', 'deposit_pending'] } }] },
    overrideAccess: true,
  })
  if (open.totalDocs >= BOOKING_LIMITS.openPerPhone) return { ok: false, error: 'too_many_open' }

  const priced = await priceLines(payload, input)
  if (!priced.ok) return priced
  const lines = priced.lines

  // Which input line each merged hold came from, to point the guest at the right line on failure.
  const holds = mergeHolds(lines.flatMap((l) => lineHolds({ ...l, fareType: l.fareType ?? null })))
  const lineOf = (h: { sku: string; day: string }) =>
    Math.max(0, lines.findIndex((l) => lineHolds({ ...l, fareType: l.fareType ?? null }).some((x) => x.sku === h.sku && x.day === h.day)))

  // Caps apply after merging, so repeating a line cannot multiply a hold.
  if (holds.some((h) => h.qty > BOOKING_LIMITS.unitsPerSkuDay) || holds.reduce((n, h) => n + h.qty, 0) > BOOKING_LIMITS.unitDays)
    return { ok: false, error: 'too_many_units' }

  // D1 has no transactions: take the units first (one atomic batch, src/lib/holds.ts), then create
  // the booking. If creating it fails, the units go straight back; if the Worker dies in between,
  // the cron releases holds that have no booking (releaseOrphanHolds).
  const holdRef = newHoldRef()
  const failed = await takeHolds(payload, holdRef, holds)
  if (failed >= 0) return { ok: false, error: 'unavailable', line: lineOf(holds[failed]) }
  const total = lines.reduce((s, l) => s + l.subtotal, 0)
  const depositTotal = lines.reduce((s, l) => s + l.deposit, 0)
  let doc
  try {
    doc = await payload.create({
      collection: 'bookings',
      overrideAccess: true,
      context: { bookingHold: true },
      depth: 0,
      data: {
        status: 'requested',
        holdRef,
        holdExpiresAt: new Date(now.getTime() + HOLD_HOURS * 3600_000).toISOString(),
        customerName: input.name,
        phone: input.phone,
        email: input.email,
        zalo: input.zalo,
        adults: input.adults,
        children: input.children,
        locale: input.locale,
        customerNote: input.note,
        consentAt: now.toISOString(),
        consentVersion: CONSENT_VERSION,
        items: lines,
        total,
        depositTotal,
      },
    })
  } catch (err) {
    // Payload writes a booking in several statements: drop whatever part of it was written, then
    // give the units back (the ledger makes this a no-op if the cron got there first).
    await run(payload, `DELETE FROM "bookings" WHERE "hold_ref" = ?`, holdRef).catch(() => 0)
    await moveInventory(payload, holdRef, 'released').catch((e) => payload.logger.error({ err: e, msg: `release ${holdRef} failed` }))
    throw err
  }
  // Staff Telegram and guest email after the response; failures are logged, never returned.
  await afterResponse(async () => {
    await sendTelegram(payload, telegramText(doc))
    await sendGuestEmail(payload, doc, 'received')
  })
  return { ok: true, code: doc.code!, total, depositTotal }
}
