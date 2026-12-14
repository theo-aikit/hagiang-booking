import { randomUUID } from 'node:crypto'
import type { D1Database, D1Result } from '@cloudflare/workers-types'
import type { Payload } from 'payload'
import { all, d1, NOW } from './d1'
import { addDays, nightsBetween } from './days'

/** One unit-day change: `qty` units of `sku` on `day`. */
export type Hold = { sku: string; day: string; qty: number }

export type HoldLine = {
  kind: 'room' | 'bus'
  sku: string
  startDay: string
  endDay?: string | null
  quantity: number
  fareType?: 'one_way' | 'round_trip' | null
}

/** The return-direction sku of a bus sku (`bus:<route>:<kind>:outbound`). */
export const returnSku = (sku: string): string => sku.replace(/:outbound$/, ':return')

/**
 * Inventory rows a booking line occupies: every night of a stay; the departure day of a
 * one-way ticket; both legs of a round trip (sku is the outbound sku by convention).
 */
export const lineHolds = (line: HoldLine): Hold[] => {
  const qty = line.quantity
  if (line.kind === 'room') return nightsBetween(line.startDay, line.endDay ?? addDays(line.startDay, 1)).map((day) => ({ sku: line.sku, day, qty }))
  if (line.fareType === 'round_trip' && line.endDay)
    return [
      { sku: line.sku, day: line.startDay, qty },
      { sku: returnSku(line.sku), day: line.endDay, qty },
    ]
  return [{ sku: line.sku, day: line.startDay, qty }]
}

/** Merge holds on the same unit-day and sort them (stable order for the ledger and for tests). */
export const mergeHolds = (holds: Hold[]): Hold[] => {
  const m = new Map<string, Hold>()
  for (const h of holds) {
    const k = `${h.sku}\u0000${h.day}`
    const cur = m.get(k)
    if (cur) cur.qty += h.qty
    else m.set(k, { ...h })
  }
  return [...m.values()].sort((a, b) => (a.sku === b.sku ? (a.day < b.day ? -1 : 1) : a.sku < b.sku ? -1 : 1))
}

export type InventoryState = 'none' | 'held' | 'sold' | 'released'

/**
 * Inventory moves on Cloudflare D1.
 *
 * D1 has no interactive transactions, only atomic batches. Every move is therefore one batch that
 * writes a row in the `inventory_moves` ledger and changes the counters:
 *
 * - `hold`: a booking takes `held` units (key: the booking's `holdRef`, created before the booking).
 * - `leave_held`: held units become sold (deposit) or are released (cancel/expire). `outcome` says which.
 * - `leave_sold`: sold units are released (cancel after the deposit).
 *
 * The ledger's primary key (ref, move) makes each move happen at most once per booking: a second
 * cancel, or a cancel racing the deposit, fails on the key and the whole batch is rolled back. The
 * counters are guarded by triggers (migration): held, sold >= 0, held + sold <= total, and no new
 * holds on a closed day. So two guests racing for the last unit cannot both get it: the second
 * batch violates the trigger and nothing of it is written. The ledger is the source of truth for a
 * booking's inventory state; `bookings.inventoryState` mirrors it for the admin.
 */

/** A new reference for a booking's holds (stored on the booking as `holdRef`). */
export const newHoldRef = (): string => randomUUID()

const COUNTS_ERROR = /inventory_counts_check|inventory_closed/
const KEY_ERROR = /UNIQUE constraint failed: inventory_moves/

const counterUpdate = (db: D1Database, h: Hold, held: number, sold: number) =>
  db
    .prepare(`UPDATE "inventory" SET "held" = "held" + ?, "sold" = "sold" + ?, "updated_at" = ${NOW} WHERE "sku" = ? AND "day" = ?`)
    .bind(held * h.qty, sold * h.qty, h.sku, h.day)

const ledgerInsert = (db: D1Database, ref: string, move: string, outcome: string | null, holds: Hold[]) =>
  db
    .prepare(`INSERT INTO "inventory_moves" ("ref", "move", "outcome", "holds", "created_at") VALUES (?, ?, ?, ?, ${NOW})`)
    .bind(ref, move, outcome, JSON.stringify(holds))

/** Index of the first hold that cannot be taken right now (missing, closed or not enough units), or -1. */
export const firstUnavailable = async (payload: Payload, holds: Hold[]): Promise<number> => {
  const rows = await all<{ sku: string; day: string; free: number; closed: number | null }>(
    payload,
    `SELECT "sku", "day", "total" - "held" - "sold" AS "free", "closed" FROM "inventory"
     WHERE ${holds.map(() => '("sku" = ? AND "day" = ?)').join(' OR ')}`,
    ...holds.flatMap((h) => [h.sku, h.day]),
  )
  const byKey = new Map(rows.map((r) => [`${r.sku}\u0000${r.day}`, r]))
  return holds.findIndex((h) => {
    const r = byKey.get(`${h.sku}\u0000${h.day}`)
    return !r || Boolean(r.closed) || r.free < h.qty
  })
}

/**
 * Hold units for a new booking, all or nothing (one D1 batch). Returns the index of a hold that
 * could not be taken (nothing was written), or -1 when all were taken.
 */
export const takeHolds = async (payload: Payload, ref: string, holds: Hold[]): Promise<number> => {
  if (!holds.length) return -1
  // Cheap pre-check: names the failing line and spares a doomed write. The batch below is what counts.
  const pre = await firstUnavailable(payload, holds)
  if (pre >= 0) return pre
  const db = d1(payload)
  let results: D1Result[]
  try {
    results = await db.batch([ledgerInsert(db, ref, 'hold', null, holds), ...holds.map((h) => counterUpdate(db, h, 1, 0))])
  } catch (err) {
    if (!COUNTS_ERROR.test(String((err as Error)?.message))) throw err
    return Math.max(0, await firstUnavailable(payload, holds))
  }
  // A row deleted between the pre-check and the batch: the UPDATE changed nothing. Give the rest back.
  const missing = results.slice(1).findIndex((r) => (r.meta?.changes ?? 0) !== 1)
  if (missing >= 0) {
    const taken = holds.filter((_, i) => (results[i + 1].meta?.changes ?? 0) === 1)
    await db.batch([ledgerInsert(db, ref, 'leave_held', 'released', taken), ...taken.map((h) => counterUpdate(db, h, -1, 0))])
    return missing
  }
  return -1
}

type LedgerRow = { move: string; outcome: string | null; holds: string }

/** A booking's inventory state and holds according to the ledger. */
export const ledgerState = async (payload: Payload, ref: string): Promise<{ state: InventoryState; holds: Hold[] }> => {
  const rows = await all<LedgerRow>(payload, `SELECT "move", "outcome", "holds" FROM "inventory_moves" WHERE "ref" = ?`, ref)
  const by = new Map(rows.map((r) => [r.move, r]))
  const hold = by.get('hold')
  if (!hold) return { state: 'none', holds: [] }
  const holds = JSON.parse(hold.holds) as Hold[]
  if (by.has('leave_sold')) return { state: 'released', holds }
  const left = by.get('leave_held')
  if (left) return { state: left.outcome === 'sold' ? 'sold' : 'released', holds }
  return { state: 'held', holds }
}

/**
 * Move a booking's units out of `held` or `sold` (one D1 batch). Returns the state afterwards.
 * If another request already moved them (staff and the expiry cron at the same moment), nothing is
 * written and the current state from the ledger is returned instead, so the caller can decide.
 */
export const moveInventory = async (payload: Payload, ref: string, to: 'sold' | 'released'): Promise<InventoryState> => {
  const { state, holds } = await ledgerState(payload, ref)
  if (state !== 'held' && state !== 'sold') return state
  if (state === 'sold' && to === 'sold') return state
  const db = d1(payload)
  const statements =
    state === 'held'
      ? [ledgerInsert(db, ref, 'leave_held', to, holds), ...holds.map((h) => (to === 'sold' ? counterUpdate(db, h, -1, 1) : counterUpdate(db, h, -1, 0)))]
      : [ledgerInsert(db, ref, 'leave_sold', 'released', holds), ...holds.map((h) => counterUpdate(db, h, 0, -1))]
  try {
    await db.batch(statements)
    return to
  } catch (err) {
    if (!KEY_ERROR.test(String((err as Error)?.message))) throw err
    return (await ledgerState(payload, ref)).state
  }
}

/**
 * Release holds whose booking was never created (the booking insert failed, or the Worker died in
 * between). Run by the cron; `olderThanMinutes` keeps it away from bookings being created right now.
 */
export const releaseOrphanHolds = async (payload: Payload, now = new Date(), olderThanMinutes = 15): Promise<number> => {
  const before = new Date(now.getTime() - olderThanMinutes * 60_000).toISOString()
  const orphans = await all<{ ref: string }>(
    payload,
    `SELECT m."ref" FROM "inventory_moves" m
     WHERE m."move" = 'hold' AND m."created_at" < ?
       AND NOT EXISTS (SELECT 1 FROM "inventory_moves" x WHERE x."ref" = m."ref" AND x."move" = 'leave_held')
       AND NOT EXISTS (SELECT 1 FROM "bookings" b WHERE b."hold_ref" = m."ref")
     LIMIT 200`,
    before,
  )
  let released = 0
  for (const o of orphans)
    try {
      if ((await moveInventory(payload, o.ref, 'released')) === 'released') released++
    } catch (err) {
      // Counters that no longer add up need a person; keep going with the others.
      payload.logger.error({ err, msg: `release orphan hold ${o.ref} failed` })
    }
  return released
}
