import { sql } from '@payloadcms/db-postgres'
import type { PostgresAdapter } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'
import { BOOKING_STATUSES } from '../collections/Bookings'
import { addDays, todayVN } from './days'

/**
 * How long guest contact data is kept after the last day of the trip (issue #9, privacy policy).
 * Bookings that ended without any money changing hands (expired, cancelled before a deposit) need
 * it only briefly; bookings with a deposit or completed trips keep it longer for disputes and
 * refunds. Change these together with the privacy policy text (src/site/privacyText.ts).
 */
export const RETENTION_DAYS = { unpaid: 90, paid: 730 } as const

const escapeRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const LABELS = BOOKING_STATUSES.map((s) => escapeRe(s.label)).join('|')
/**
 * Status-change entries written by the bookings hook, built from the real status labels:
 * "Chờ cọc → Đã cọc (staff@x)". A free-text note never matches unless it starts with two status
 * labels exactly like that, and the hook writes notes as "<note> (<who>)".
 */
export const STATUS_NOTE = `^(${LABELS}) → (${LABELS}) \\([^()]*\\)$`

/** What replaces the guest's name; also how anonymised bookings are recognised. */
export const ANONYMISED = '[đã ẩn danh]'

/**
 * Anonymise guest data of finished bookings past their retention period (and of `deposited`
 * bookings staff never closed, once the paid period after the trip has passed). Keeps what accounting and
 * commission statements need (code, lines, amounts, status log) and drops who the guest was: name,
 * phone (set to the marker, so the required field still validates in the admin and lookups never
 * match), email, Zalo, the guest's note, staff notes (they often quote the guest) and the deposit
 * transfer reference. Status-change entries in the log ("A → B (staff)") are kept.
 * One transaction; idempotent (anonymised bookings no longer match). Returns how many were done.
 */
export const anonymiseExpiredGuestData = async (
  payload: Payload,
  today = todayVN(),
  /** Tests only: limit the run to these bookings so a test never touches other data in the DB. */
  onlyIds?: number[],
): Promise<number> => {
  const unpaidBefore = addDays(today, -RETENTION_DAYS.unpaid)
  const paidBefore = addDays(today, -RETENTION_DAYS.paid)
  const db = (payload.db as unknown as PostgresAdapter).drizzle
  return db.transaction(async (tx) => {
    const done = await tx.execute(sql`
      UPDATE "bookings" SET "customer_name" = ${ANONYMISED}, "phone" = ${ANONYMISED}, "email" = NULL, "zalo" = NULL,
        "customer_note" = NULL, "updated_at" = now()
      WHERE "id" IN (
        SELECT b."id" FROM "bookings" b
        LEFT JOIN "bookings_items" i ON i."_parent_id" = b."id"
        WHERE b."status" IN ('completed', 'cancelled', 'expired', 'deposited') AND b."customer_name" <> ${ANONYMISED}
          ${onlyIds ? sql`AND b."id" IN (${sql.join(onlyIds.map((id) => sql`${id}`), sql`, `)})` : sql``}
        GROUP BY b."id"
        HAVING coalesce(max(coalesce(i."end_day", i."start_day")), to_char(b."created_at" AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD'))
          < CASE
              WHEN b."status" IN ('completed', 'deposited') OR EXISTS (SELECT 1 FROM "deposits" d WHERE d."booking_id" = b."id") THEN ${paidBefore}
              ELSE ${unpaidBefore}
            END
      )
      RETURNING "id"`)
    const ids = done.rows.map((r) => Number((r as { id: number | string }).id))
    if (!ids.length) return 0
    const idList = sql.join(
      ids.map((id) => sql`${id}`),
      sql`, `,
    )
    await tx.execute(sql`
      UPDATE "bookings_staff_log" SET "note" = ${ANONYMISED}
      WHERE "_parent_id" IN (${idList}) AND "note" !~ ${STATUS_NOTE}`)
    await tx.execute(sql`UPDATE "deposits" SET "transfer_reference" = NULL WHERE "booking_id" IN (${idList})`)
    return ids.length
  })
}
