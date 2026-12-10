import type { Payload, PayloadRequest } from 'payload'
import { addDays, todayVN } from './days'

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
