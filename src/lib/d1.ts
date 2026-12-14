import type { Payload } from 'payload'
import type { D1Database } from '@cloudflare/workers-types'

/**
 * Raw access to Cloudflare D1 (SQLite), for the few places where Payload's Local API is not enough:
 * atomic inventory moves, upserts and bulk maintenance. D1 has no interactive transactions; the
 * only atomic unit is `batch()` (all statements commit, or none do).
 */
export const d1 = (payload: Payload): D1Database => (payload.db as unknown as { client: D1Database }).client

/** Current time in the format Payload stores dates in SQLite (ISO 8601, milliseconds, UTC). */
export const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`

/** Run one statement and return its rows. */
export const all = async <T = Record<string, unknown>>(payload: Payload, query: string, ...params: unknown[]): Promise<T[]> =>
  (await d1(payload).prepare(query).bind(...params).all<T>()).results

/** Run one statement and return how many rows it changed. */
export const run = async (payload: Payload, query: string, ...params: unknown[]): Promise<number> =>
  (await d1(payload).prepare(query).bind(...params).run()).meta.changes ?? 0

/**
 * Delete inventory rows by sku. Payload's bulk delete binds one variable per document (it also
 * clears their admin preferences), which breaks D1's limit of 100 bound variables per statement.
 */
export const deleteInventory = async (payload: Payload, skus: string[]): Promise<number> => {
  let n = 0
  for (let i = 0; i < skus.length; i += 90) {
    const part = skus.slice(i, i + 90)
    n += await run(payload, `DELETE FROM "inventory" WHERE "sku" IN (${part.map(() => '?').join(', ')})`, ...part)
  }
  return n
}
