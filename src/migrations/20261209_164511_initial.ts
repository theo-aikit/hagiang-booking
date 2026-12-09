import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."_locales" AS ENUM('vi', 'en');
  CREATE TYPE "public"."enum_bookings_items_kind" AS ENUM('room', 'bus');
  CREATE TYPE "public"."enum_bookings_status" AS ENUM('requested', 'confirmed_by_staff', 'deposit_pending', 'deposited', 'completed', 'expired', 'cancelled');
  CREATE TYPE "public"."enum_bookings_locale" AS ENUM('vi', 'en');
  CREATE TYPE "public"."enum_commission_statements_status" AS ENUM('draft', 'sent', 'paid');
  CREATE TYPE "public"."enum_providers_amenities" AS ENUM('wifi', 'breakfast', 'hot_water', 'heater', 'air_conditioning', 'parking', 'motorbike_rental', 'restaurant', 'mountain_view', 'pickup');
  CREATE TYPE "public"."enum_providers_type" AS ENUM('homestay', 'bus_operator', 'motorbike', 'easy_rider');
  CREATE TYPE "public"."enum_room_types_room_kind" AS ENUM('private', 'dorm_bed', 'bungalow');
  CREATE TYPE "public"."enum_bus_routes_cabins_kind" AS ENUM('single', 'double', 'sleeper', 'limousine');
  CREATE TYPE "public"."enum_posts_category" AS ENUM('guide', 'attraction', 'itinerary', 'food');
  CREATE TYPE "public"."enum_posts_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__posts_v_version_category" AS ENUM('guide', 'attraction', 'itinerary', 'food');
  CREATE TYPE "public"."enum__posts_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__posts_v_published_locale" AS ENUM('vi', 'en');
  CREATE TYPE "public"."enum_users_role" AS ENUM('admin', 'staff');
  CREATE TABLE "bookings_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"kind" "enum_bookings_items_kind" NOT NULL,
  	"provider_id" integer NOT NULL,
  	"sku" varchar NOT NULL,
  	"room_type_id" integer,
  	"bus_route_id" integer,
  	"start_day" varchar NOT NULL,
  	"end_day" varchar,
  	"quantity" numeric DEFAULT 1 NOT NULL,
  	"pickup_point" varchar,
  	"label" varchar,
  	"subtotal" numeric NOT NULL,
  	"deposit" numeric
  );
  
  CREATE TABLE "bookings_staff_log" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"at" timestamp(3) with time zone,
  	"note" varchar NOT NULL
  );
  
  CREATE TABLE "bookings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"code" varchar,
  	"status" "enum_bookings_status" DEFAULT 'requested' NOT NULL,
  	"hold_expires_at" timestamp(3) with time zone,
  	"customer_name" varchar NOT NULL,
  	"phone" varchar NOT NULL,
  	"email" varchar,
  	"adults" numeric DEFAULT 2,
  	"children" numeric DEFAULT 0,
  	"locale" "enum_bookings_locale" DEFAULT 'vi',
  	"total" numeric NOT NULL,
  	"deposit_total" numeric,
  	"customer_note" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "deposits" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"booking_id" integer NOT NULL,
  	"provider_id" integer NOT NULL,
  	"amount" numeric NOT NULL,
  	"transfer_reference" varchar,
  	"confirmed_at" timestamp(3) with time zone,
  	"confirmed_by_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "commission_statements" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"provider_id" integer NOT NULL,
  	"month" varchar NOT NULL,
  	"bookings_count" numeric DEFAULT 0,
  	"gross_amount" numeric DEFAULT 0,
  	"commission_percent" numeric,
  	"commission_amount" numeric DEFAULT 0,
  	"status" "enum_commission_statements_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "commission_statements_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"bookings_id" integer
  );
  
  CREATE TABLE "inventory" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"sku" varchar NOT NULL,
  	"day" varchar NOT NULL,
  	"total" numeric NOT NULL,
  	"held" numeric DEFAULT 0 NOT NULL,
  	"sold" numeric DEFAULT 0 NOT NULL,
  	"price_override" numeric,
  	"closed" boolean DEFAULT false,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "providers_amenities" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_providers_amenities",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "providers" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"type" "enum_providers_type" NOT NULL,
  	"slug" varchar NOT NULL,
  	"active" boolean DEFAULT true,
  	"is_demo" boolean DEFAULT false,
  	"destination_id" integer NOT NULL,
  	"area" varchar,
  	"address" varchar,
  	"geo_lat" numeric,
  	"geo_lng" numeric,
  	"contact_owner_name" varchar,
  	"contact_phone" varchar,
  	"contact_zalo" varchar,
  	"contact_email" varchar,
  	"bank_bank_bin" varchar,
  	"bank_account_number" varchar,
  	"bank_account_name" varchar,
  	"deposit_percent" numeric DEFAULT 50,
  	"commission_percent" numeric,
  	"cancellation_policy_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "providers_locales" (
  	"short_description" varchar,
  	"description" jsonb,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "providers_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"media_id" integer
  );
  
  CREATE TABLE "room_types" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"provider_id" integer NOT NULL,
  	"active" boolean DEFAULT true,
  	"capacity" numeric DEFAULT 2 NOT NULL,
  	"quantity" numeric DEFAULT 1 NOT NULL,
  	"bed_type" varchar,
  	"room_kind" "enum_room_types_room_kind" DEFAULT 'private',
  	"weekday_price" numeric NOT NULL,
  	"weekend_price" numeric,
  	"holiday_price" numeric,
  	"web_discount" numeric DEFAULT 0,
  	"breakfast_included" boolean DEFAULT false,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "room_types_locales" (
  	"name" varchar NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "room_types_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar,
  	"locale" "_locales"
  );
  
  CREATE TABLE "room_types_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"media_id" integer
  );
  
  CREATE TABLE "bus_routes_cabins" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"kind" "enum_bus_routes_cabins_kind" NOT NULL,
  	"seats_per_trip" numeric NOT NULL,
  	"one_way_price" numeric NOT NULL,
  	"round_trip_price" numeric
  );
  
  CREATE TABLE "bus_routes_pickup_points" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"province" varchar NOT NULL,
  	"address" varchar NOT NULL,
  	"surcharge" numeric DEFAULT 0
  );
  
  CREATE TABLE "bus_routes" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"operator_id" integer NOT NULL,
  	"active" boolean DEFAULT true,
  	"origin" varchar DEFAULT 'Hà Nội' NOT NULL,
  	"destination_name" varchar DEFAULT 'Hà Giang' NOT NULL,
  	"outbound_departure" varchar NOT NULL,
  	"return_departure" varchar,
  	"duration_hours" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "bus_routes_locales" (
  	"notes" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "destinations_areas" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"code" varchar NOT NULL
  );
  
  CREATE TABLE "destinations" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"slug" varchar NOT NULL,
  	"hero_image_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "destinations_locales" (
  	"name" varchar NOT NULL,
  	"summary" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "cancellation_policies_rules" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"min_days_before" numeric NOT NULL,
  	"fee_percent" numeric NOT NULL
  );
  
  CREATE TABLE "cancellation_policies" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cancellation_policies_locales" (
  	"summary" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "holidays" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"day" varchar NOT NULL,
  	"name" varchar NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "posts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"slug" varchar,
  	"category" "enum_posts_category",
  	"destination_id" integer,
  	"area" varchar,
  	"cover_id" integer,
  	"geo_lat" numeric,
  	"geo_lng" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"_status" "enum_posts_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "posts_locales" (
  	"title" varchar,
  	"excerpt" varchar,
  	"content" jsonb,
  	"seo_meta_title" varchar,
  	"seo_meta_description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "_posts_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_slug" varchar,
  	"version_category" "enum__posts_v_version_category",
  	"version_destination_id" integer,
  	"version_area" varchar,
  	"version_cover_id" integer,
  	"version_geo_lat" numeric,
  	"version_geo_lng" numeric,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version__status" "enum__posts_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"snapshot" boolean,
  	"published_locale" "enum__posts_v_published_locale",
  	"latest" boolean
  );
  
  CREATE TABLE "_posts_v_locales" (
  	"version_title" varchar,
  	"version_excerpt" varchar,
  	"version_content" jsonb,
  	"version_seo_meta_title" varchar,
  	"version_seo_meta_description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "media" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"url" varchar,
  	"thumbnail_u_r_l" varchar,
  	"filename" varchar,
  	"mime_type" varchar,
  	"filesize" numeric,
  	"width" numeric,
  	"height" numeric,
  	"focal_x" numeric,
  	"focal_y" numeric,
  	"sizes_thumb_url" varchar,
  	"sizes_thumb_width" numeric,
  	"sizes_thumb_height" numeric,
  	"sizes_thumb_mime_type" varchar,
  	"sizes_thumb_filesize" numeric,
  	"sizes_thumb_filename" varchar,
  	"sizes_card_url" varchar,
  	"sizes_card_width" numeric,
  	"sizes_card_height" numeric,
  	"sizes_card_mime_type" varchar,
  	"sizes_card_filesize" numeric,
  	"sizes_card_filename" varchar,
  	"sizes_og_url" varchar,
  	"sizes_og_width" numeric,
  	"sizes_og_height" numeric,
  	"sizes_og_mime_type" varchar,
  	"sizes_og_filesize" numeric,
  	"sizes_og_filename" varchar
  );
  
  CREATE TABLE "media_locales" (
  	"alt" varchar NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "users_sessions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"created_at" timestamp(3) with time zone,
  	"expires_at" timestamp(3) with time zone NOT NULL
  );
  
  CREATE TABLE "users" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"role" "enum_users_role" DEFAULT 'staff' NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"email" varchar NOT NULL,
  	"reset_password_token" varchar,
  	"reset_password_expiration" timestamp(3) with time zone,
  	"salt" varchar,
  	"hash" varchar,
  	"reset_password_requested_at" timestamp(3) with time zone,
  	"login_attempts" numeric DEFAULT 0,
  	"lock_until" timestamp(3) with time zone
  );
  
  CREATE TABLE "payload_kv" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"data" jsonb NOT NULL
  );
  
  CREATE TABLE "payload_locked_documents" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"global_slug" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload_locked_documents_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"bookings_id" integer,
  	"deposits_id" integer,
  	"commission_statements_id" integer,
  	"inventory_id" integer,
  	"providers_id" integer,
  	"room_types_id" integer,
  	"bus_routes_id" integer,
  	"destinations_id" integer,
  	"cancellation_policies_id" integer,
  	"holidays_id" integer,
  	"posts_id" integer,
  	"media_id" integer,
  	"users_id" integer
  );
  
  CREATE TABLE "payload_preferences" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar,
  	"value" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload_preferences_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"users_id" integer
  );
  
  CREATE TABLE "payload_migrations" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"batch" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "bookings_items" ADD CONSTRAINT "bookings_items_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."providers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "bookings_items" ADD CONSTRAINT "bookings_items_room_type_id_room_types_id_fk" FOREIGN KEY ("room_type_id") REFERENCES "public"."room_types"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "bookings_items" ADD CONSTRAINT "bookings_items_bus_route_id_bus_routes_id_fk" FOREIGN KEY ("bus_route_id") REFERENCES "public"."bus_routes"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "bookings_items" ADD CONSTRAINT "bookings_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bookings_staff_log" ADD CONSTRAINT "bookings_staff_log_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "deposits" ADD CONSTRAINT "deposits_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "deposits" ADD CONSTRAINT "deposits_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."providers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "deposits" ADD CONSTRAINT "deposits_confirmed_by_id_users_id_fk" FOREIGN KEY ("confirmed_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "commission_statements" ADD CONSTRAINT "commission_statements_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."providers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "commission_statements_rels" ADD CONSTRAINT "commission_statements_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."commission_statements"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "commission_statements_rels" ADD CONSTRAINT "commission_statements_rels_bookings_fk" FOREIGN KEY ("bookings_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "providers_amenities" ADD CONSTRAINT "providers_amenities_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."providers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "providers" ADD CONSTRAINT "providers_destination_id_destinations_id_fk" FOREIGN KEY ("destination_id") REFERENCES "public"."destinations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "providers" ADD CONSTRAINT "providers_cancellation_policy_id_cancellation_policies_id_fk" FOREIGN KEY ("cancellation_policy_id") REFERENCES "public"."cancellation_policies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "providers_locales" ADD CONSTRAINT "providers_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."providers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "providers_rels" ADD CONSTRAINT "providers_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."providers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "providers_rels" ADD CONSTRAINT "providers_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "room_types" ADD CONSTRAINT "room_types_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."providers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "room_types_locales" ADD CONSTRAINT "room_types_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."room_types"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "room_types_texts" ADD CONSTRAINT "room_types_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."room_types"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "room_types_rels" ADD CONSTRAINT "room_types_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."room_types"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "room_types_rels" ADD CONSTRAINT "room_types_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bus_routes_cabins" ADD CONSTRAINT "bus_routes_cabins_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."bus_routes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bus_routes_pickup_points" ADD CONSTRAINT "bus_routes_pickup_points_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."bus_routes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bus_routes" ADD CONSTRAINT "bus_routes_operator_id_providers_id_fk" FOREIGN KEY ("operator_id") REFERENCES "public"."providers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "bus_routes_locales" ADD CONSTRAINT "bus_routes_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."bus_routes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "destinations_areas" ADD CONSTRAINT "destinations_areas_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."destinations"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "destinations" ADD CONSTRAINT "destinations_hero_image_id_media_id_fk" FOREIGN KEY ("hero_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "destinations_locales" ADD CONSTRAINT "destinations_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."destinations"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cancellation_policies_rules" ADD CONSTRAINT "cancellation_policies_rules_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cancellation_policies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cancellation_policies_locales" ADD CONSTRAINT "cancellation_policies_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cancellation_policies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "posts" ADD CONSTRAINT "posts_destination_id_destinations_id_fk" FOREIGN KEY ("destination_id") REFERENCES "public"."destinations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "posts" ADD CONSTRAINT "posts_cover_id_media_id_fk" FOREIGN KEY ("cover_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "posts_locales" ADD CONSTRAINT "posts_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_posts_v" ADD CONSTRAINT "_posts_v_parent_id_posts_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."posts"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v" ADD CONSTRAINT "_posts_v_version_destination_id_destinations_id_fk" FOREIGN KEY ("version_destination_id") REFERENCES "public"."destinations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v" ADD CONSTRAINT "_posts_v_version_cover_id_media_id_fk" FOREIGN KEY ("version_cover_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v_locales" ADD CONSTRAINT "_posts_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_posts_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "media_locales" ADD CONSTRAINT "media_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "users_sessions" ADD CONSTRAINT "users_sessions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."payload_locked_documents"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_bookings_fk" FOREIGN KEY ("bookings_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_deposits_fk" FOREIGN KEY ("deposits_id") REFERENCES "public"."deposits"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_commission_statements_fk" FOREIGN KEY ("commission_statements_id") REFERENCES "public"."commission_statements"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_inventory_fk" FOREIGN KEY ("inventory_id") REFERENCES "public"."inventory"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_providers_fk" FOREIGN KEY ("providers_id") REFERENCES "public"."providers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_room_types_fk" FOREIGN KEY ("room_types_id") REFERENCES "public"."room_types"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_bus_routes_fk" FOREIGN KEY ("bus_routes_id") REFERENCES "public"."bus_routes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_destinations_fk" FOREIGN KEY ("destinations_id") REFERENCES "public"."destinations"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_cancellation_policies_fk" FOREIGN KEY ("cancellation_policies_id") REFERENCES "public"."cancellation_policies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_holidays_fk" FOREIGN KEY ("holidays_id") REFERENCES "public"."holidays"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_posts_fk" FOREIGN KEY ("posts_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."payload_preferences"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "bookings_items_order_idx" ON "bookings_items" USING btree ("_order");
  CREATE INDEX "bookings_items_parent_id_idx" ON "bookings_items" USING btree ("_parent_id");
  CREATE INDEX "bookings_items_provider_idx" ON "bookings_items" USING btree ("provider_id");
  CREATE INDEX "bookings_items_room_type_idx" ON "bookings_items" USING btree ("room_type_id");
  CREATE INDEX "bookings_items_bus_route_idx" ON "bookings_items" USING btree ("bus_route_id");
  CREATE INDEX "bookings_staff_log_order_idx" ON "bookings_staff_log" USING btree ("_order");
  CREATE INDEX "bookings_staff_log_parent_id_idx" ON "bookings_staff_log" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "bookings_code_idx" ON "bookings" USING btree ("code");
  CREATE INDEX "bookings_status_idx" ON "bookings" USING btree ("status");
  CREATE INDEX "bookings_phone_idx" ON "bookings" USING btree ("phone");
  CREATE INDEX "bookings_updated_at_idx" ON "bookings" USING btree ("updated_at");
  CREATE INDEX "bookings_created_at_idx" ON "bookings" USING btree ("created_at");
  CREATE INDEX "deposits_booking_idx" ON "deposits" USING btree ("booking_id");
  CREATE INDEX "deposits_provider_idx" ON "deposits" USING btree ("provider_id");
  CREATE INDEX "deposits_confirmed_by_idx" ON "deposits" USING btree ("confirmed_by_id");
  CREATE INDEX "deposits_updated_at_idx" ON "deposits" USING btree ("updated_at");
  CREATE INDEX "deposits_created_at_idx" ON "deposits" USING btree ("created_at");
  CREATE INDEX "commission_statements_provider_idx" ON "commission_statements" USING btree ("provider_id");
  CREATE INDEX "commission_statements_updated_at_idx" ON "commission_statements" USING btree ("updated_at");
  CREATE INDEX "commission_statements_created_at_idx" ON "commission_statements" USING btree ("created_at");
  CREATE UNIQUE INDEX "provider_month_idx" ON "commission_statements" USING btree ("provider_id","month");
  CREATE INDEX "commission_statements_rels_order_idx" ON "commission_statements_rels" USING btree ("order");
  CREATE INDEX "commission_statements_rels_parent_idx" ON "commission_statements_rels" USING btree ("parent_id");
  CREATE INDEX "commission_statements_rels_path_idx" ON "commission_statements_rels" USING btree ("path");
  CREATE INDEX "commission_statements_rels_bookings_id_idx" ON "commission_statements_rels" USING btree ("bookings_id");
  CREATE INDEX "inventory_sku_idx" ON "inventory" USING btree ("sku");
  CREATE INDEX "inventory_day_idx" ON "inventory" USING btree ("day");
  CREATE INDEX "inventory_updated_at_idx" ON "inventory" USING btree ("updated_at");
  CREATE INDEX "inventory_created_at_idx" ON "inventory" USING btree ("created_at");
  CREATE UNIQUE INDEX "sku_day_idx" ON "inventory" USING btree ("sku","day");
  CREATE INDEX "providers_amenities_order_idx" ON "providers_amenities" USING btree ("order");
  CREATE INDEX "providers_amenities_parent_idx" ON "providers_amenities" USING btree ("parent_id");
  CREATE UNIQUE INDEX "providers_slug_idx" ON "providers" USING btree ("slug");
  CREATE INDEX "providers_destination_idx" ON "providers" USING btree ("destination_id");
  CREATE INDEX "providers_cancellation_policy_idx" ON "providers" USING btree ("cancellation_policy_id");
  CREATE INDEX "providers_updated_at_idx" ON "providers" USING btree ("updated_at");
  CREATE INDEX "providers_created_at_idx" ON "providers" USING btree ("created_at");
  CREATE UNIQUE INDEX "providers_locales_locale_parent_id_unique" ON "providers_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "providers_locales_parent_id_idx" ON "providers_locales" USING btree ("_parent_id");
  CREATE INDEX "providers_rels_order_idx" ON "providers_rels" USING btree ("order");
  CREATE INDEX "providers_rels_parent_idx" ON "providers_rels" USING btree ("parent_id");
  CREATE INDEX "providers_rels_path_idx" ON "providers_rels" USING btree ("path");
  CREATE INDEX "providers_rels_media_id_idx" ON "providers_rels" USING btree ("media_id");
  CREATE INDEX "room_types_provider_idx" ON "room_types" USING btree ("provider_id");
  CREATE INDEX "room_types_updated_at_idx" ON "room_types" USING btree ("updated_at");
  CREATE INDEX "room_types_created_at_idx" ON "room_types" USING btree ("created_at");
  CREATE UNIQUE INDEX "room_types_locales_locale_parent_id_unique" ON "room_types_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "room_types_locales_parent_id_idx" ON "room_types_locales" USING btree ("_parent_id");
  CREATE INDEX "room_types_texts_order_parent" ON "room_types_texts" USING btree ("order","parent_id");
  CREATE INDEX "room_types_texts_locale_parent" ON "room_types_texts" USING btree ("locale","parent_id");
  CREATE INDEX "room_types_rels_order_idx" ON "room_types_rels" USING btree ("order");
  CREATE INDEX "room_types_rels_parent_idx" ON "room_types_rels" USING btree ("parent_id");
  CREATE INDEX "room_types_rels_path_idx" ON "room_types_rels" USING btree ("path");
  CREATE INDEX "room_types_rels_media_id_idx" ON "room_types_rels" USING btree ("media_id");
  CREATE INDEX "bus_routes_cabins_order_idx" ON "bus_routes_cabins" USING btree ("_order");
  CREATE INDEX "bus_routes_cabins_parent_id_idx" ON "bus_routes_cabins" USING btree ("_parent_id");
  CREATE INDEX "bus_routes_pickup_points_order_idx" ON "bus_routes_pickup_points" USING btree ("_order");
  CREATE INDEX "bus_routes_pickup_points_parent_id_idx" ON "bus_routes_pickup_points" USING btree ("_parent_id");
  CREATE INDEX "bus_routes_operator_idx" ON "bus_routes" USING btree ("operator_id");
  CREATE INDEX "bus_routes_updated_at_idx" ON "bus_routes" USING btree ("updated_at");
  CREATE INDEX "bus_routes_created_at_idx" ON "bus_routes" USING btree ("created_at");
  CREATE UNIQUE INDEX "bus_routes_locales_locale_parent_id_unique" ON "bus_routes_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "bus_routes_locales_parent_id_idx" ON "bus_routes_locales" USING btree ("_parent_id");
  CREATE INDEX "destinations_areas_order_idx" ON "destinations_areas" USING btree ("_order");
  CREATE INDEX "destinations_areas_parent_id_idx" ON "destinations_areas" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "destinations_slug_idx" ON "destinations" USING btree ("slug");
  CREATE INDEX "destinations_hero_image_idx" ON "destinations" USING btree ("hero_image_id");
  CREATE INDEX "destinations_updated_at_idx" ON "destinations" USING btree ("updated_at");
  CREATE INDEX "destinations_created_at_idx" ON "destinations" USING btree ("created_at");
  CREATE UNIQUE INDEX "destinations_locales_locale_parent_id_unique" ON "destinations_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "destinations_locales_parent_id_idx" ON "destinations_locales" USING btree ("_parent_id");
  CREATE INDEX "cancellation_policies_rules_order_idx" ON "cancellation_policies_rules" USING btree ("_order");
  CREATE INDEX "cancellation_policies_rules_parent_id_idx" ON "cancellation_policies_rules" USING btree ("_parent_id");
  CREATE INDEX "cancellation_policies_updated_at_idx" ON "cancellation_policies" USING btree ("updated_at");
  CREATE INDEX "cancellation_policies_created_at_idx" ON "cancellation_policies" USING btree ("created_at");
  CREATE UNIQUE INDEX "cancellation_policies_locales_locale_parent_id_unique" ON "cancellation_policies_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "cancellation_policies_locales_parent_id_idx" ON "cancellation_policies_locales" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "holidays_day_idx" ON "holidays" USING btree ("day");
  CREATE INDEX "holidays_updated_at_idx" ON "holidays" USING btree ("updated_at");
  CREATE INDEX "holidays_created_at_idx" ON "holidays" USING btree ("created_at");
  CREATE UNIQUE INDEX "posts_slug_idx" ON "posts" USING btree ("slug");
  CREATE INDEX "posts_destination_idx" ON "posts" USING btree ("destination_id");
  CREATE INDEX "posts_cover_idx" ON "posts" USING btree ("cover_id");
  CREATE INDEX "posts_updated_at_idx" ON "posts" USING btree ("updated_at");
  CREATE INDEX "posts_created_at_idx" ON "posts" USING btree ("created_at");
  CREATE INDEX "posts__status_idx" ON "posts" USING btree ("_status");
  CREATE UNIQUE INDEX "posts_locales_locale_parent_id_unique" ON "posts_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "posts_locales_parent_id_idx" ON "posts_locales" USING btree ("_parent_id");
  CREATE INDEX "_posts_v_parent_idx" ON "_posts_v" USING btree ("parent_id");
  CREATE INDEX "_posts_v_version_version_slug_idx" ON "_posts_v" USING btree ("version_slug");
  CREATE INDEX "_posts_v_version_version_destination_idx" ON "_posts_v" USING btree ("version_destination_id");
  CREATE INDEX "_posts_v_version_version_cover_idx" ON "_posts_v" USING btree ("version_cover_id");
  CREATE INDEX "_posts_v_version_version_updated_at_idx" ON "_posts_v" USING btree ("version_updated_at");
  CREATE INDEX "_posts_v_version_version_created_at_idx" ON "_posts_v" USING btree ("version_created_at");
  CREATE INDEX "_posts_v_version_version__status_idx" ON "_posts_v" USING btree ("version__status");
  CREATE INDEX "_posts_v_created_at_idx" ON "_posts_v" USING btree ("created_at");
  CREATE INDEX "_posts_v_updated_at_idx" ON "_posts_v" USING btree ("updated_at");
  CREATE INDEX "_posts_v_snapshot_idx" ON "_posts_v" USING btree ("snapshot");
  CREATE INDEX "_posts_v_published_locale_idx" ON "_posts_v" USING btree ("published_locale");
  CREATE INDEX "_posts_v_latest_idx" ON "_posts_v" USING btree ("latest");
  CREATE UNIQUE INDEX "_posts_v_locales_locale_parent_id_unique" ON "_posts_v_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_posts_v_locales_parent_id_idx" ON "_posts_v_locales" USING btree ("_parent_id");
  CREATE INDEX "media_updated_at_idx" ON "media" USING btree ("updated_at");
  CREATE INDEX "media_created_at_idx" ON "media" USING btree ("created_at");
  CREATE UNIQUE INDEX "media_filename_idx" ON "media" USING btree ("filename");
  CREATE INDEX "media_sizes_thumb_sizes_thumb_filename_idx" ON "media" USING btree ("sizes_thumb_filename");
  CREATE INDEX "media_sizes_card_sizes_card_filename_idx" ON "media" USING btree ("sizes_card_filename");
  CREATE INDEX "media_sizes_og_sizes_og_filename_idx" ON "media" USING btree ("sizes_og_filename");
  CREATE UNIQUE INDEX "media_locales_locale_parent_id_unique" ON "media_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "media_locales_parent_id_idx" ON "media_locales" USING btree ("_parent_id");
  CREATE INDEX "users_sessions_order_idx" ON "users_sessions" USING btree ("_order");
  CREATE INDEX "users_sessions_parent_id_idx" ON "users_sessions" USING btree ("_parent_id");
  CREATE INDEX "users_updated_at_idx" ON "users" USING btree ("updated_at");
  CREATE INDEX "users_created_at_idx" ON "users" USING btree ("created_at");
  CREATE UNIQUE INDEX "users_email_idx" ON "users" USING btree ("email");
  CREATE UNIQUE INDEX "payload_kv_key_idx" ON "payload_kv" USING btree ("key");
  CREATE INDEX "payload_locked_documents_global_slug_idx" ON "payload_locked_documents" USING btree ("global_slug");
  CREATE INDEX "payload_locked_documents_updated_at_idx" ON "payload_locked_documents" USING btree ("updated_at");
  CREATE INDEX "payload_locked_documents_created_at_idx" ON "payload_locked_documents" USING btree ("created_at");
  CREATE INDEX "payload_locked_documents_rels_order_idx" ON "payload_locked_documents_rels" USING btree ("order");
  CREATE INDEX "payload_locked_documents_rels_parent_idx" ON "payload_locked_documents_rels" USING btree ("parent_id");
  CREATE INDEX "payload_locked_documents_rels_path_idx" ON "payload_locked_documents_rels" USING btree ("path");
  CREATE INDEX "payload_locked_documents_rels_bookings_id_idx" ON "payload_locked_documents_rels" USING btree ("bookings_id");
  CREATE INDEX "payload_locked_documents_rels_deposits_id_idx" ON "payload_locked_documents_rels" USING btree ("deposits_id");
  CREATE INDEX "payload_locked_documents_rels_commission_statements_id_idx" ON "payload_locked_documents_rels" USING btree ("commission_statements_id");
  CREATE INDEX "payload_locked_documents_rels_inventory_id_idx" ON "payload_locked_documents_rels" USING btree ("inventory_id");
  CREATE INDEX "payload_locked_documents_rels_providers_id_idx" ON "payload_locked_documents_rels" USING btree ("providers_id");
  CREATE INDEX "payload_locked_documents_rels_room_types_id_idx" ON "payload_locked_documents_rels" USING btree ("room_types_id");
  CREATE INDEX "payload_locked_documents_rels_bus_routes_id_idx" ON "payload_locked_documents_rels" USING btree ("bus_routes_id");
  CREATE INDEX "payload_locked_documents_rels_destinations_id_idx" ON "payload_locked_documents_rels" USING btree ("destinations_id");
  CREATE INDEX "payload_locked_documents_rels_cancellation_policies_id_idx" ON "payload_locked_documents_rels" USING btree ("cancellation_policies_id");
  CREATE INDEX "payload_locked_documents_rels_holidays_id_idx" ON "payload_locked_documents_rels" USING btree ("holidays_id");
  CREATE INDEX "payload_locked_documents_rels_posts_id_idx" ON "payload_locked_documents_rels" USING btree ("posts_id");
  CREATE INDEX "payload_locked_documents_rels_media_id_idx" ON "payload_locked_documents_rels" USING btree ("media_id");
  CREATE INDEX "payload_locked_documents_rels_users_id_idx" ON "payload_locked_documents_rels" USING btree ("users_id");
  CREATE INDEX "payload_preferences_key_idx" ON "payload_preferences" USING btree ("key");
  CREATE INDEX "payload_preferences_updated_at_idx" ON "payload_preferences" USING btree ("updated_at");
  CREATE INDEX "payload_preferences_created_at_idx" ON "payload_preferences" USING btree ("created_at");
  CREATE INDEX "payload_preferences_rels_order_idx" ON "payload_preferences_rels" USING btree ("order");
  CREATE INDEX "payload_preferences_rels_parent_idx" ON "payload_preferences_rels" USING btree ("parent_id");
  CREATE INDEX "payload_preferences_rels_path_idx" ON "payload_preferences_rels" USING btree ("path");
  CREATE INDEX "payload_preferences_rels_users_id_idx" ON "payload_preferences_rels" USING btree ("users_id");
  CREATE INDEX "payload_migrations_updated_at_idx" ON "payload_migrations" USING btree ("updated_at");
  CREATE INDEX "payload_migrations_created_at_idx" ON "payload_migrations" USING btree ("created_at");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "bookings_items" CASCADE;
  DROP TABLE "bookings_staff_log" CASCADE;
  DROP TABLE "bookings" CASCADE;
  DROP TABLE "deposits" CASCADE;
  DROP TABLE "commission_statements" CASCADE;
  DROP TABLE "commission_statements_rels" CASCADE;
  DROP TABLE "inventory" CASCADE;
  DROP TABLE "providers_amenities" CASCADE;
  DROP TABLE "providers" CASCADE;
  DROP TABLE "providers_locales" CASCADE;
  DROP TABLE "providers_rels" CASCADE;
  DROP TABLE "room_types" CASCADE;
  DROP TABLE "room_types_locales" CASCADE;
  DROP TABLE "room_types_texts" CASCADE;
  DROP TABLE "room_types_rels" CASCADE;
  DROP TABLE "bus_routes_cabins" CASCADE;
  DROP TABLE "bus_routes_pickup_points" CASCADE;
  DROP TABLE "bus_routes" CASCADE;
  DROP TABLE "bus_routes_locales" CASCADE;
  DROP TABLE "destinations_areas" CASCADE;
  DROP TABLE "destinations" CASCADE;
  DROP TABLE "destinations_locales" CASCADE;
  DROP TABLE "cancellation_policies_rules" CASCADE;
  DROP TABLE "cancellation_policies" CASCADE;
  DROP TABLE "cancellation_policies_locales" CASCADE;
  DROP TABLE "holidays" CASCADE;
  DROP TABLE "posts" CASCADE;
  DROP TABLE "posts_locales" CASCADE;
  DROP TABLE "_posts_v" CASCADE;
  DROP TABLE "_posts_v_locales" CASCADE;
  DROP TABLE "media" CASCADE;
  DROP TABLE "media_locales" CASCADE;
  DROP TABLE "users_sessions" CASCADE;
  DROP TABLE "users" CASCADE;
  DROP TABLE "payload_kv" CASCADE;
  DROP TABLE "payload_locked_documents" CASCADE;
  DROP TABLE "payload_locked_documents_rels" CASCADE;
  DROP TABLE "payload_preferences" CASCADE;
  DROP TABLE "payload_preferences_rels" CASCADE;
  DROP TABLE "payload_migrations" CASCADE;
  DROP TYPE "public"."_locales";
  DROP TYPE "public"."enum_bookings_items_kind";
  DROP TYPE "public"."enum_bookings_status";
  DROP TYPE "public"."enum_bookings_locale";
  DROP TYPE "public"."enum_commission_statements_status";
  DROP TYPE "public"."enum_providers_amenities";
  DROP TYPE "public"."enum_providers_type";
  DROP TYPE "public"."enum_room_types_room_kind";
  DROP TYPE "public"."enum_bus_routes_cabins_kind";
  DROP TYPE "public"."enum_posts_category";
  DROP TYPE "public"."enum_posts_status";
  DROP TYPE "public"."enum__posts_v_version_category";
  DROP TYPE "public"."enum__posts_v_version_status";
  DROP TYPE "public"."enum__posts_v_published_locale";
  DROP TYPE "public"."enum_users_role";`)
}
