import { sql } from '@payloadcms/db-postgres'
import type { PostgresAdapter } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest } from 'payload'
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

/** Merge holds on the same unit-day and sort them, so concurrent bookings lock rows in the same order. */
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

type Tx = { execute: (q: ReturnType<typeof sql>) => Promise<{ rows: unknown[] }> }

/**
 * The drizzle handle for the request's transaction (or the pool when there is none).
 * Payload may store `req.transactionID` as a promise, so it is awaited.
 */
export const txFor = async (payload: Payload, req?: Partial<PayloadRequest>): Promise<Tx> => {
  const db = payload.db as unknown as PostgresAdapter
  const id = await req?.transactionID
  const session = typeof id === 'string' || typeof id === 'number' ? db.sessions?.[id] : undefined
  return (session?.db ?? db.drizzle) as unknown as Tx
}

/** True when `req` carries a live transaction. Inventory moves must never run outside one. */
export const inTransaction = async (payload: Payload, req?: Partial<PayloadRequest>): Promise<boolean> => {
  const id = await req?.transactionID
  return (typeof id === 'string' || typeof id === 'number') && Boolean((payload.db as unknown as PostgresAdapter).sessions?.[id])
}

/**
 * Hold units inside the caller's transaction. Each UPDATE re-checks `total - held - sold >= qty`
 * under the row lock, so two bookings racing for the last unit cannot both succeed.
 * Returns the index of the first hold that could not be taken, or -1 when all were taken.
 * The caller must roll back on failure.
 */
export const takeHolds = async (tx: Tx, holds: Hold[]): Promise<number> => {
  for (let i = 0; i < holds.length; i++) {
    const h = holds[i]
    const res = await tx.execute(sql`
      UPDATE "inventory" SET "held" = "held" + ${h.qty}, "updated_at" = now()
      WHERE "sku" = ${h.sku} AND "day" = ${h.day}
        AND coalesce("closed", false) = false
        AND "total" - "held" - "sold" >= ${h.qty}
      RETURNING "id"`)
    if (res.rows.length !== 1) return i
  }
  return -1
}

/**
 * Give back held units (cancelled or expired before the deposit). No clamping: if the counters
 * ever drift, the CHECK constraint (held >= 0) fails the transaction instead of hiding it.
 */
export const releaseHolds = async (tx: Tx, holds: Hold[]): Promise<void> => {
  for (const h of holds)
    await tx.execute(sql`
      UPDATE "inventory" SET "held" = "held" - ${h.qty}, "updated_at" = now()
      WHERE "sku" = ${h.sku} AND "day" = ${h.day}`)
}

/** Give back sold units (cancelled after the deposit). */
export const releaseSold = async (tx: Tx, holds: Hold[]): Promise<void> => {
  for (const h of holds)
    await tx.execute(sql`
      UPDATE "inventory" SET "sold" = "sold" - ${h.qty}, "updated_at" = now()
      WHERE "sku" = ${h.sku} AND "day" = ${h.day}`)
}

/** Deposit received: held units become sold. */
export const holdsToSold = async (tx: Tx, holds: Hold[]): Promise<void> => {
  for (const h of holds)
    await tx.execute(sql`
      UPDATE "inventory" SET "held" = "held" - ${h.qty}, "sold" = "sold" + ${h.qty}, "updated_at" = now()
      WHERE "sku" = ${h.sku} AND "day" = ${h.day}`)
}
