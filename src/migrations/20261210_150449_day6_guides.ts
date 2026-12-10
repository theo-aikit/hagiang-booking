import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "destinations_areas_locales" (
  	"summary" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" varchar NOT NULL
  );
  
  ALTER TABLE "posts" ADD COLUMN "is_demo" boolean DEFAULT false;
  ALTER TABLE "_posts_v" ADD COLUMN "version_is_demo" boolean DEFAULT false;
  ALTER TABLE "destinations_areas_locales" ADD CONSTRAINT "destinations_areas_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."destinations_areas"("id") ON DELETE cascade ON UPDATE no action;
  CREATE UNIQUE INDEX "destinations_areas_locales_locale_parent_id_unique" ON "destinations_areas_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "destinations_areas_locales_parent_id_idx" ON "destinations_areas_locales" USING btree ("_parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE IF EXISTS "destinations_areas_locales" CASCADE;
  ALTER TABLE "posts" DROP COLUMN IF EXISTS "is_demo";
  ALTER TABLE "_posts_v" DROP COLUMN IF EXISTS "version_is_demo";`)
}
