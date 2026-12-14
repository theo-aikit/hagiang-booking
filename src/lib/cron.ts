import { timingSafeEqual } from 'node:crypto'
import type { Payload } from 'payload'
import { run } from './d1'
import { releaseOrphanHolds } from './holds'
import { extendInventoryWindow } from './inventory'
import { anonymiseExpiredGuestData } from './retention'

/** Constant-time check of `Authorization: Bearer $CRON_SECRET`. No secret configured = refuse. */
export const cronAuthorized = (header: string | null, secret = process.env.CRON_SECRET): boolean => {
  if (!secret || secret.length < 16 || !header) return false
  const a = Buffer.from(header)
  const b = Buffer.from(`Bearer ${secret}`)
  return a.length === b.length && timingSafeEqual(a, b)
}

export const UNPAID = ['requested', 'confirmed_by_staff', 'deposit_pending'] as const

/**
 * Expire unpaid bookings whose hold has run out (issue #34). Each booking is updated through
 * Payload, so the bookings hook releases its units (atomic D1 batch) and writes the staff
 * log. Deposited bookings are never touched. Safe to re-run: expired bookings no longer match.
 */
export const expireHolds = async (payload: Payload, now = new Date()): Promise<{ expired: string[]; failed: string[] }> => {
  const due = await payload.find({
    collection: 'bookings',
    where: { and: [{ status: { in: [...UNPAID] } }, { holdExpiresAt: { less_than: now.toISOString() } }] },
    overrideAccess: true,
    pagination: false,
    depth: 0,
    select: { code: true },
    limit: 500,
  })
  const expired: string[] = []
  const failed: string[] = []
  for (const b of due.docs) {
    try {
      await payload.update({ collection: 'bookings', id: b.id, data: { status: 'expired' }, overrideAccess: true, context: { actor: 'Cron hết hạn giữ chỗ' } })
      expired.push(b.code ?? String(b.id))
    } catch (err) {
      // A booking changed by staff at the same moment (e.g. to deposited) is not an error worth stopping for.
      payload.logger.warn(`expire ${b.code}: ${err instanceof Error ? err.message : 'failed'}`)
      failed.push(b.code ?? String(b.id))
    }
  }
  return { expired, failed }
}

/** Drop rate-limit counters whose window ended more than a day ago. */
export const purgeRateLimits = async (payload: Payload, now = new Date()): Promise<number> => {
  return run(payload, `DELETE FROM "rate_limits" WHERE "window_start" < ?`, new Date(now.getTime() - 2 * 86400_000).toISOString())
}

export const runCron = async (payload: Payload) => {
  const holds = await expireHolds(payload)
  const orphanHoldsReleased = await releaseOrphanHolds(payload)
  const inventoryRowsAdded = await extendInventoryWindow(payload)
  const rateLimitsPurged = await purgeRateLimits(payload)
  const guestsAnonymised = await anonymiseExpiredGuestData(payload)
  return { ...holds, orphanHoldsReleased, inventoryRowsAdded, rateLimitsPurged, guestsAnonymised }
}
