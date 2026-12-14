import type { Payload } from 'payload'
import { all, d1, NOW } from './d1'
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
 * Per booking one atomic D1 batch; idempotent (anonymised bookings no longer match). Returns how many were done.
 */
export const anonymiseExpiredGuestData = async (
  payload: Payload,
  today = todayVN(),
  /** Tests only: limit the run to these bookings so a test never touches other data in the DB. */
  onlyIds?: number[],
): Promise<number> => {
  const unpaidBefore = addDays(today, -RETENTION_DAYS.unpaid)
  const paidBefore = addDays(today, -RETENTION_DAYS.paid)
  // Last day of the trip, or the booking day (Vietnam time, UTC+7) for a booking without lines.
  const due = await all<{ id: number }>(
    payload,
    `SELECT b."id" FROM "bookings" b
     LEFT JOIN "bookings_items" i ON i."_parent_id" = b."id"
     WHERE b."status" IN ('completed', 'cancelled', 'expired', 'deposited') AND b."customer_name" <> ?1
       ${onlyIds ? `AND b."id" IN (${onlyIds.map((id) => Number(id)).join(', ')})` : ''}
     GROUP BY b."id"
     HAVING coalesce(max(coalesce(i."end_day", i."start_day")), date(b."created_at", '+7 hours'))
       < CASE
           WHEN b."status" IN ('completed', 'deposited') OR EXISTS (SELECT 1 FROM "deposits" d WHERE d."booking_id" = b."id") THEN ?2
           ELSE ?3
         END
     LIMIT 500`,
    ANONYMISED,
    paidBefore,
    unpaidBefore,
  )
  if (!due.length) return 0
  const statusNote = new RegExp(STATUS_NOTE)
  const db = d1(payload)
  for (const { id } of due) {
    // SQLite has no regex operator: pick the staff notes to blank here.
    const notes = await all<{ id: string; note: string }>(payload, `SELECT "id", "note" FROM "bookings_staff_log" WHERE "_parent_id" = ?`, id)
    const blank = notes.filter((n) => !statusNote.test(n.note ?? ''))
    await db.batch([
      db
        .prepare(
          `UPDATE "bookings" SET "customer_name" = ?1, "phone" = ?1, "email" = NULL, "zalo" = NULL, "customer_note" = NULL, "updated_at" = ${NOW}
           WHERE "id" = ?2`,
        )
        .bind(ANONYMISED, id),
      ...blank.map((n) => db.prepare(`UPDATE "bookings_staff_log" SET "note" = ? WHERE "id" = ?`).bind(ANONYMISED, n.id)),
      db.prepare(`UPDATE "deposits" SET "transfer_reference" = NULL WHERE "booking_id" = ?`).bind(id),
    ])
  }
  return due.length
}
