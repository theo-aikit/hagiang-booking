import type { Payload } from 'payload'
import { addDays, nightsBetween, todayVN } from './days'
import { INVENTORY_WINDOW_DAYS } from './inventory'
import { quoteNights, type InventoryDay, type NightQuote } from './pricing'
import { roomSku } from './sku'
import { isValidDay } from './validate'

/** Longest range one availability request may ask for. */
export const MAX_RANGE_DAYS = 62
export const MAX_ROOM_TYPES = 20

export type RangeCheck = { ok: true; from: string; to: string } | { ok: false; error: string }

/** [from, to) must be valid days, start today or later, end inside the inventory window. */
export const checkRange = (from: unknown, to: unknown, today = todayVN()): RangeCheck => {
  if (!isValidDay(from) || !isValidDay(to)) return { ok: false, error: 'from and to must be YYYY-MM-DD' }
  if (from < today) return { ok: false, error: 'from must be today or later' }
  if (to <= from) return { ok: false, error: 'to must be after from' }
  if (to > addDays(today, INVENTORY_WINDOW_DAYS)) return { ok: false, error: 'to is beyond the booking window' }
  if (to > addDays(from, MAX_RANGE_DAYS)) return { ok: false, error: `range is limited to ${MAX_RANGE_DAYS} days` }
  return { ok: true, from, to }
}

export const holidaySet = async (payload: Payload, from: string, to: string): Promise<Set<string>> => {
  const res = await payload.find({
    collection: 'holidays',
    where: { and: [{ day: { greater_than_equal: from } }, { day: { less_than: to } }] },
    pagination: false,
    depth: 0,
    select: { day: true },
  })
  return new Set(res.docs.map((h) => h.day))
}

/**
 * Public price and availability calendar for room types.
 * Room types are read with public access, so inactive rooms or providers are silently left out.
 * Inventory is read with overrideAccess, but only computed price and units leave this function.
 */
export const roomCalendars = async (
  payload: Payload,
  roomTypeIds: number[],
  from: string,
  to: string,
): Promise<Record<string, NightQuote[]>> => {
  if (!roomTypeIds.length) return {}
  const rooms = await payload.find({
    collection: 'room-types',
    where: { id: { in: roomTypeIds } },
    overrideAccess: false,
    pagination: false,
    depth: 0,
    select: { weekdayPrice: true, weekendPrice: true, holidayPrice: true, webDiscount: true },
  })
  if (!rooms.docs.length) return {}
  const [holidays, inv] = await Promise.all([
    holidaySet(payload, from, to),
    payload.find({
      collection: 'inventory',
      where: {
        and: [
          { sku: { in: rooms.docs.map((r) => roomSku(r.id)) } },
          { day: { greater_than_equal: from } },
          { day: { less_than: to } },
        ],
      },
      overrideAccess: true,
      pagination: false,
      depth: 0,
      select: { sku: true, day: true, total: true, held: true, sold: true, closed: true, priceOverride: true },
    }),
  ])
  const bySku = new Map<string, Map<string, InventoryDay>>()
  for (const row of inv.docs) {
    if (!bySku.has(row.sku)) bySku.set(row.sku, new Map())
    bySku.get(row.sku)!.set(row.day, row)
  }
  const days = nightsBetween(from, to)
  const out: Record<string, NightQuote[]> = {}
  for (const r of rooms.docs) {
    out[String(r.id)] = quoteNights(r, days, holidays, bySku.get(roomSku(r.id)) ?? new Map())
  }
  return out
}
