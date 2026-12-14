import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

/**
 * Guards that make overselling impossible on D1, which has no interactive transactions
 * (see src/lib/holds.ts):
 *
 * - Triggers replace Postgres' CHECK (held >= 0 AND sold >= 0 AND held + sold <= total): SQLite cannot
 *   add a CHECK to an existing table, and Payload may rebuild the table in later migrations. A trigger
 *   error aborts the statement, and in a D1 batch the whole batch.
 * - No new holds on a closed day.
 * - The `inventory_moves` ledger: one row per move per booking; its primary key makes each move
 *   happen once. Not a Payload collection: only src/lib/holds.ts writes it.
 * - `booking_transitions`: one row per status a booking leaves. The status flow has no cycles, so
 *   its key (booking_id, from_status) lets only one of two concurrent status changes through; the
 *   inventory move rides in the same batch.
 *
 * If a later migration rebuilds `inventory` (drizzle's "__new_inventory" copy), recreate the
 * triggers there: tests/int/booking.int.spec.ts fails when they are missing.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TRIGGER \`inventory_counts_check_insert\` BEFORE INSERT ON \`inventory\`
    WHEN NEW.\`held\` < 0 OR NEW.\`sold\` < 0 OR NEW.\`held\` + NEW.\`sold\` > NEW.\`total\`
    BEGIN SELECT RAISE(ABORT, 'inventory_counts_check'); END;`)
  await db.run(sql`CREATE TRIGGER \`inventory_counts_check_update\` BEFORE UPDATE ON \`inventory\`
    WHEN NEW.\`held\` < 0 OR NEW.\`sold\` < 0 OR NEW.\`held\` + NEW.\`sold\` > NEW.\`total\`
    BEGIN SELECT RAISE(ABORT, 'inventory_counts_check'); END;`)
  await db.run(sql`CREATE TRIGGER \`inventory_closed_no_new_holds\` BEFORE UPDATE OF \`held\` ON \`inventory\`
    WHEN NEW.\`held\` > OLD.\`held\` AND coalesce(NEW.\`closed\`, 0) <> 0
    BEGIN SELECT RAISE(ABORT, 'inventory_closed'); END;`)
  await db.run(sql`CREATE TABLE \`inventory_moves\` (
    \`ref\` text NOT NULL,
    \`move\` text NOT NULL CHECK (\`move\` IN ('hold', 'leave_held', 'leave_sold')),
    \`outcome\` text CHECK (\`outcome\` IS NULL OR \`outcome\` IN ('sold', 'released')),
    \`holds\` text NOT NULL,
    \`created_at\` text NOT NULL,
    PRIMARY KEY (\`ref\`, \`move\`)
  );`)
  await db.run(sql`CREATE TABLE \`booking_transitions\` (
    \`booking_id\` integer NOT NULL,
    \`from_status\` text NOT NULL,
    \`to_status\` text NOT NULL,
    \`created_at\` text NOT NULL,
    PRIMARY KEY (\`booking_id\`, \`from_status\`)
  );`)
  await db.run(sql`CREATE INDEX \`inventory_moves_created_at_idx\` ON \`inventory_moves\` (\`move\`, \`created_at\`);`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE IF EXISTS \`booking_transitions\`;`)
  await db.run(sql`DROP TABLE IF EXISTS \`inventory_moves\`;`)
  await db.run(sql`DROP TRIGGER IF EXISTS \`inventory_closed_no_new_holds\`;`)
  await db.run(sql`DROP TRIGGER IF EXISTS \`inventory_counts_check_update\`;`)
  await db.run(sql`DROP TRIGGER IF EXISTS \`inventory_counts_check_insert\`;`)
}
