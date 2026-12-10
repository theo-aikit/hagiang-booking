import type { Payload, PayloadRequest } from 'payload'
import { sql } from '@payloadcms/db-postgres'
import { addDays, todayVN } from './days'
import { txFor } from './holds'
import { busSku, roomSku } from './sku'

export const INVENTORY_WINDOW_DAYS = 180

/**
 * Make sure every day in [today, today + window) has an inventory row for `sku`,
 * and that future rows carry the current `total` (never below held + sold).
 */
export const syncInventory = async (
  payload: Payload,
  sku: string,
  total: number,
  req?: PayloadRequest,
  windowDays = INVENTORY_WINDOW_DAYS,
): Promise<void> => {
  const start = todayVN()
  const end = addDays(start, windowDays)
  const existing = await payload.find({
    collection: 'inventory',
    where: { and: [{ sku: { equals: sku } }, { day: { greater_than_equal: start } }, { day: { less_than: end } }] },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
    select: { day: true, total: true, held: true, sold: true },
  })
  const byDay = new Map(existing.docs.map((d) => [d.day, d]))
  for (let day = start; day < end; day = addDays(day, 1)) {
    const row = byDay.get(day)
    if (!row) {
      await payload.create({ collection: 'inventory', data: { sku, day, total, held: 0, sold: 0 }, overrideAccess: true, req })
    } else if (row.total !== total) {
      const floor = (row.held ?? 0) + (row.sold ?? 0)
      await payload.update({
        collection: 'inventory',
        id: row.id,
        data: { total: Math.max(total, floor) },
        overrideAccess: true,
        req,
      })
    }
  }
}

/**
 * Daily: make sure every room type and bus direction has rows up to today + window
 * (issue #34). Only inserts missing rows (ON CONFLICT DO NOTHING), so it is safe to run
 * twice or concurrently. Totals of existing rows are kept; product hooks update them.
 */
export const extendInventoryWindow = async (payload: Payload, windowDays = INVENTORY_WINDOW_DAYS): Promise<number> => {
  const start = todayVN()
  const end = addDays(start, windowDays)
  const targets: { sku: string; total: number }[] = []
  const rooms = await payload.find({ collection: 'room-types', overrideAccess: true, pagination: false, depth: 0, select: { active: true, quantity: true } })
  for (const r of rooms.docs) targets.push({ sku: roomSku(r.id), total: r.active === false ? 0 : (r.quantity ?? 0) })
  const routes = await payload.find({
    collection: 'bus-routes',
    overrideAccess: true,
    pagination: false,
    depth: 0,
    select: { active: true, outboundDeparture: true, returnDeparture: true, cabins: true },
  })
  for (const r of routes.docs)
    for (const c of r.cabins ?? []) {
      if (typeof c.seatsPerTrip !== 'number') continue
      const total = r.active === false ? 0 : c.seatsPerTrip
      targets.push({ sku: busSku(r.id, c.kind, 'outbound'), total: r.outboundDeparture ? total : 0 })
      targets.push({ sku: busSku(r.id, c.kind, 'return'), total: r.returnDeparture ? total : 0 })
    }
  const tx = await txFor(payload)
  let inserted = 0
  for (const t of targets) {
    const res = await tx.execute(sql`
      INSERT INTO "inventory" ("sku", "day", "total", "held", "sold", "closed", "updated_at", "created_at")
      SELECT ${t.sku}, to_char(d, 'YYYY-MM-DD'), ${t.total}, 0, 0, false, now(), now()
      FROM generate_series(${start}::date, ${end}::date - 1, interval '1 day') AS d
      ON CONFLICT ("sku", "day") DO NOTHING
      RETURNING "id"`)
    inserted += res.rows.length
  }
  return inserted
}
