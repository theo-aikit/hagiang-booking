import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "inventory" ADD CONSTRAINT "inventory_counts_check" CHECK ("held" >= 0 AND "sold" >= 0 AND "held" + "sold" <= "total");
   CREATE TYPE "public"."enum_bookings_items_fare_type" AS ENUM('one_way', 'round_trip');
  ALTER TABLE "bookings_items" ADD COLUMN "cabin_kind" varchar;
  ALTER TABLE "bookings_items" ADD COLUMN "fare_type" "enum_bookings_items_fare_type" DEFAULT 'one_way';
  ALTER TABLE "bookings_items" ADD COLUMN "commission_percent" numeric;
  ALTER TABLE "bus_routes_cabins" ADD COLUMN "persons_per_cabin" numeric DEFAULT 1 NOT NULL;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "inventory" DROP CONSTRAINT IF EXISTS "inventory_counts_check";
   ALTER TABLE "bookings_items" DROP COLUMN "cabin_kind";
  ALTER TABLE "bookings_items" DROP COLUMN "fare_type";
  ALTER TABLE "bookings_items" DROP COLUMN "commission_percent";
  ALTER TABLE "bus_routes_cabins" DROP COLUMN "persons_per_cabin";
  DROP TYPE "public"."enum_bookings_items_fare_type";`)
}
