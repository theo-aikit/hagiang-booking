import type { Payload } from 'payload'
import type { D1Database } from '@cloudflare/workers-types'
import { addDays, todayVN } from './days'
import { d1, NOW } from './d1'
import { busSku, roomSku } from './sku'

export const INVENTORY_WINDOW_DAYS = 180

/**
 * One statement that inserts the missing rows of `sku` for every day in [start, end) (a recursive
 * CTE generates the days). Existing rows are left alone (ON CONFLICT DO NOTHING), so it is safe to
 * run twice or concurrently.
 */
const insertMissingDays = (db: D1Database, sku: string, total: number, start: string, end: string) =>
  db
    .prepare(
      `WITH RECURSIVE d("day") AS (SELECT ?1 UNION ALL SELECT date("day", '+1 day') FROM d WHERE "day" < date(?2, '-1 day'))
       INSERT INTO "inventory" ("sku", "day", "total", "held", "sold", "closed", "updated_at", "created_at")
       SELECT ?3, "day", ?4, 0, 0, 0, ${NOW}, ${NOW} FROM d WHERE "day" < ?2
       ON CONFLICT ("sku", "day") DO NOTHING`,
    )
    .bind(start, end, sku, total)

/**
 * Make sure every day in [today, today + window) has an inventory row for `sku`, and that future
 * rows carry the current `total` (never below held + sold). Two statements in one batch.
 */
export const syncInventory = async (payload: Payload, sku: string, total: number, windowDays = INVENTORY_WINDOW_DAYS): Promise<void> => {
  const start = todayVN()
  const end = addDays(start, windowDays)
  const db = d1(payload)
  await db.batch([
    insertMissingDays(db, sku, total, start, end),
    db
      .prepare(
        `UPDATE "inventory" SET "total" = max(?1, "held" + "sold"), "updated_at" = ${NOW}
         WHERE "sku" = ?2 AND "day" >= ?3 AND "total" <> max(?1, "held" + "sold")`,
      )
      .bind(total, sku, start),
  ])
}

/**
 * Daily: make sure every room type and bus direction has rows up to today + window
 * (issue #34). Only inserts missing rows, so it is safe to run twice or concurrently.
 * Totals of existing rows are kept; product hooks update them.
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
  if (!targets.length) return 0
  const db = d1(payload)
  const results = await db.batch(targets.map((t) => insertMissingDays(db, t.sku, t.total, start, end)))
  return results.reduce((n, r) => n + (r.meta?.changes ?? 0), 0)
}
