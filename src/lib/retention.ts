import { sql } from '@payloadcms/db-postgres'
import type { PostgresAdapter } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'
import { addDays, todayVN } from './days'

/**
 * How long guest contact data is kept after the last day of the trip (issue #9, privacy policy).
 * Bookings that ended without any money changing hands (expired, cancelled before a deposit) need
 * it only briefly; bookings with a deposit or completed trips keep it longer for disputes and
 * refunds. Change these together with the privacy policy text (src/site/privacyText.ts).
 */
export const RETENTION_DAYS = { unpaid: 90, paid: 730 } as const

/** Status-change entries written by the bookings hook: "Chờ cọc → Đã cọc (staff@x)". */
const STATUS_NOTE = '^[^()]+ → [^()]+ \\(.*\\)$'

/** What replaces the guest's name; also how anonymised bookings are recognised. */
export const ANONYMISED = '[đã ẩn danh]'

/**
 * Anonymise guest data of finished bookings past their retention period. Keeps what accounting and
 * commission statements need (code, lines, amounts, status log) and drops who the guest was: name,
 * phone, email, Zalo, the guest's note, staff notes (they often quote the guest) and the deposit
 * transfer reference. Status-change entries in the log ("A → B (staff)") are kept.
 * One transaction; idempotent (anonymised bookings no longer match). Returns how many were done.
 */
export const anonymiseExpiredGuestData = async (payload: Payload, today = todayVN()): Promise<number> => {
  const unpaidBefore = addDays(today, -RETENTION_DAYS.unpaid)
  const paidBefore = addDays(today, -RETENTION_DAYS.paid)
  const db = (payload.db as unknown as PostgresAdapter).drizzle
  return db.transaction(async (tx) => {
    const done = await tx.execute(sql`
      UPDATE "bookings" SET "customer_name" = ${ANONYMISED}, "phone" = '', "email" = NULL, "zalo" = NULL,
        "customer_note" = NULL, "updated_at" = now()
      WHERE "id" IN (
        SELECT b."id" FROM "bookings" b
        LEFT JOIN "bookings_items" i ON i."_parent_id" = b."id"
        WHERE b."status" IN ('completed', 'cancelled', 'expired') AND b."customer_name" <> ${ANONYMISED}
        GROUP BY b."id"
        HAVING coalesce(max(coalesce(i."end_day", i."start_day")), to_char(b."created_at" AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD'))
          < CASE
              WHEN b."status" = 'completed' OR EXISTS (SELECT 1 FROM "deposits" d WHERE d."booking_id" = b."id") THEN ${paidBefore}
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
