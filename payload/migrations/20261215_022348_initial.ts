import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "payload"."enum_services_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum__services_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum_service_areas_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum__service_areas_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum_admins_role" AS ENUM('owner', 'editor');
  CREATE TYPE "payload"."enum_home_page_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum__home_page_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum_about_page_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum__about_page_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum_laura_page_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum__laura_page_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum_contact_page_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum__contact_page_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum_services_page_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum__services_page_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum_service_areas_page_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum__service_areas_page_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum_faq_page_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum__faq_page_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum_resources_page_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum__resources_page_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum_tax_center_page_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum__tax_center_page_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum_security_page_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum__security_page_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum_privacy_page_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum__privacy_page_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum_terms_page_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum__terms_page_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum_disclaimer_page_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum__disclaimer_page_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum_photo_credits_page_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum__photo_credits_page_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum_site_map_page_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum__site_map_page_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum_site_settings_status" AS ENUM('draft', 'published');
  CREATE TYPE "payload"."enum__site_settings_v_version_status" AS ENUM('draft', 'published');
  CREATE TABLE "payload"."services_sections_paragraphs" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "payload"."services_sections" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar
  );
  
  CREATE TABLE "payload"."services_includes" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"body" varchar
  );
  
  CREATE TABLE "payload"."services" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"slug" varchar,
  	"order" numeric DEFAULT 0,
  	"image_id" integer,
  	"summary" varchar,
  	"lede" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"_status" "payload"."enum_services_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "payload"."_services_v_version_sections_paragraphs" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"text" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "payload"."_services_v_version_sections" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "payload"."_services_v_version_includes" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"body" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "payload"."_services_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_title" varchar,
  	"version_slug" varchar,
  	"version_order" numeric DEFAULT 0,
  	"version_image_id" integer,
  	"version_summary" varchar,
  	"version_lede" varchar,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version__status" "payload"."enum__services_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "payload"."service_areas" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"slug" varchar,
  	"abbr" varchar,
  	"home" boolean DEFAULT false,
  	"order" numeric DEFAULT 0,
  	"image_id" integer,
  	"summary" varchar,
  	"filing" varchar,
  	"focus" varchar,
  	"local" varchar,
  	"agency_name" varchar,
  	"agency_url" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"_status" "payload"."enum_service_areas_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "payload"."_service_areas_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_name" varchar,
  	"version_slug" varchar,
  	"version_abbr" varchar,
  	"version_home" boolean DEFAULT false,
  	"version_order" numeric DEFAULT 0,
  	"version_image_id" integer,
  	"version_summary" varchar,
  	"version_filing" varchar,
  	"version_focus" varchar,
  	"version_local" varchar,
  	"version_agency_name" varchar,
  	"version_agency_url" varchar,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version__status" "payload"."enum__service_areas_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "payload"."media" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"alt" varchar NOT NULL,
  	"credit" varchar,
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
  	"sizes_card_url" varchar,
  	"sizes_card_width" numeric,
  	"sizes_card_height" numeric,
  	"sizes_card_mime_type" varchar,
  	"sizes_card_filesize" numeric,
  	"sizes_card_filename" varchar,
  	"sizes_hero_url" varchar,
  	"sizes_hero_width" numeric,
  	"sizes_hero_height" numeric,
  	"sizes_hero_mime_type" varchar,
  	"sizes_hero_filesize" numeric,
  	"sizes_hero_filename" varchar
  );
  
  CREATE TABLE "payload"."admins_sessions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"created_at" timestamp(3) with time zone,
  	"expires_at" timestamp(3) with time zone NOT NULL
  );
  
  CREATE TABLE "payload"."admins" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"role" "payload"."enum_admins_role" DEFAULT 'editor' NOT NULL,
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
  
  CREATE TABLE "payload"."payload_kv" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"data" jsonb NOT NULL
  );
  
  CREATE TABLE "payload"."payload_locked_documents" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"global_slug" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload"."payload_locked_documents_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"services_id" integer,
  	"service_areas_id" integer,
  	"media_id" integer,
  	"admins_id" integer
  );
  
  CREATE TABLE "payload"."payload_preferences" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar,
  	"value" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload"."payload_preferences_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"admins_id" integer
  );
  
  CREATE TABLE "payload"."payload_migrations" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"batch" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload"."home_page_reasons" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"body" varchar
  );
  
  CREATE TABLE "payload"."home_page" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"hero_eyebrow" varchar,
  	"hero_title" varchar,
  	"hero_lede" varchar,
  	"hero_primary_label" varchar,
  	"hero_call_label" varchar,
  	"hero_image_id" integer,
  	"hero_image_alt" varchar,
  	"practice_eyebrow" varchar,
  	"practice_title" varchar,
  	"practice_lede" varchar,
  	"practice_button_label" varchar,
  	"practice_laura_name" varchar,
  	"practice_laura_caption" varchar,
  	"services_intro_eyebrow" varchar,
  	"services_intro_title" varchar,
  	"services_intro_lede" varchar,
  	"services_intro_link_label" varchar,
  	"services_intro_more_label" varchar,
  	"reasons_intro_eyebrow" varchar,
  	"reasons_intro_title" varchar,
  	"areas_intro_eyebrow" varchar,
  	"areas_intro_title" varchar,
  	"areas_intro_lede" varchar,
  	"areas_intro_link_label" varchar,
  	"areas_intro_office_label" varchar,
  	"process_eyebrow" varchar,
  	"process_title" varchar,
  	"closing_eyebrow" varchar,
  	"closing_title" varchar,
  	"closing_lede" varchar,
  	"closing_button_label" varchar,
  	"_status" "payload"."enum_home_page_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "payload"."home_page_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"services_id" integer
  );
  
  CREATE TABLE "payload"."_home_page_v_version_reasons" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"body" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "payload"."_home_page_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_hero_eyebrow" varchar,
  	"version_hero_title" varchar,
  	"version_hero_lede" varchar,
  	"version_hero_primary_label" varchar,
  	"version_hero_call_label" varchar,
  	"version_hero_image_id" integer,
  	"version_hero_image_alt" varchar,
  	"version_practice_eyebrow" varchar,
  	"version_practice_title" varchar,
  	"version_practice_lede" varchar,
  	"version_practice_button_label" varchar,
  	"version_practice_laura_name" varchar,
  	"version_practice_laura_caption" varchar,
  	"version_services_intro_eyebrow" varchar,
  	"version_services_intro_title" varchar,
  	"version_services_intro_lede" varchar,
  	"version_services_intro_link_label" varchar,
  	"version_services_intro_more_label" varchar,
  	"version_reasons_intro_eyebrow" varchar,
  	"version_reasons_intro_title" varchar,
  	"version_areas_intro_eyebrow" varchar,
  	"version_areas_intro_title" varchar,
  	"version_areas_intro_lede" varchar,
  	"version_areas_intro_link_label" varchar,
  	"version_areas_intro_office_label" varchar,
  	"version_process_eyebrow" varchar,
  	"version_process_title" varchar,
  	"version_closing_eyebrow" varchar,
  	"version_closing_title" varchar,
  	"version_closing_lede" varchar,
  	"version_closing_button_label" varchar,
  	"version__status" "payload"."enum__home_page_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "payload"."_home_page_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"services_id" integer
  );
  
  CREATE TABLE "payload"."about_page" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"eyebrow" varchar,
  	"title" varchar,
  	"lede" varchar,
  	"intro" jsonb,
  	"body" jsonb,
  	"_status" "payload"."enum_about_page_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "payload"."_about_page_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_eyebrow" varchar,
  	"version_title" varchar,
  	"version_lede" varchar,
  	"version_intro" jsonb,
  	"version_body" jsonb,
  	"version__status" "payload"."enum__about_page_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "payload"."laura_page" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"eyebrow" varchar,
  	"title" varchar,
  	"lede" varchar,
  	"body" jsonb,
  	"_status" "payload"."enum_laura_page_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "payload"."_laura_page_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_eyebrow" varchar,
  	"version_title" varchar,
  	"version_lede" varchar,
  	"version_body" jsonb,
  	"version__status" "payload"."enum__laura_page_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "payload"."contact_page" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"eyebrow" varchar,
  	"title" varchar,
  	"lede" varchar,
  	"call_label" varchar,
  	"email_label" varchar,
  	"mail_label" varchar,
  	"body" jsonb,
  	"_status" "payload"."enum_contact_page_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "payload"."_contact_page_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_eyebrow" varchar,
  	"version_title" varchar,
  	"version_lede" varchar,
  	"version_call_label" varchar,
  	"version_email_label" varchar,
  	"version_mail_label" varchar,
  	"version_body" jsonb,
  	"version__status" "payload"."enum__contact_page_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "payload"."services_page" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"eyebrow" varchar,
  	"title" varchar,
  	"lede" varchar,
  	"body" jsonb,
  	"_status" "payload"."enum_services_page_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "payload"."_services_page_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_eyebrow" varchar,
  	"version_title" varchar,
  	"version_lede" varchar,
  	"version_body" jsonb,
  	"version__status" "payload"."enum__services_page_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "payload"."service_areas_page" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"eyebrow" varchar,
  	"title" varchar,
  	"lede" varchar,
  	"office_label" varchar,
  	"body" jsonb,
  	"_status" "payload"."enum_service_areas_page_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "payload"."_service_areas_page_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_eyebrow" varchar,
  	"version_title" varchar,
  	"version_lede" varchar,
  	"version_office_label" varchar,
  	"version_body" jsonb,
  	"version__status" "payload"."enum__service_areas_page_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "payload"."faq_page" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"eyebrow" varchar,
  	"title" varchar,
  	"lede" varchar,
  	"body" jsonb,
  	"_status" "payload"."enum_faq_page_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "payload"."_faq_page_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_eyebrow" varchar,
  	"version_title" varchar,
  	"version_lede" varchar,
  	"version_body" jsonb,
  	"version__status" "payload"."enum__faq_page_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "payload"."resources_page" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"eyebrow" varchar,
  	"title" varchar,
  	"lede" varchar,
  	"steps_heading" varchar,
  	"body" jsonb,
  	"_status" "payload"."enum_resources_page_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "payload"."_resources_page_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_eyebrow" varchar,
  	"version_title" varchar,
  	"version_lede" varchar,
  	"version_steps_heading" varchar,
  	"version_body" jsonb,
  	"version__status" "payload"."enum__resources_page_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "payload"."tax_center_page_federal_links" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"href" varchar,
  	"note" varchar
  );
  
  CREATE TABLE "payload"."tax_center_page" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"eyebrow" varchar,
  	"title" varchar,
  	"lede" varchar,
  	"federal_heading" varchar,
  	"states_heading" varchar,
  	"body" jsonb,
  	"_status" "payload"."enum_tax_center_page_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "payload"."_tax_center_page_v_version_federal_links" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"href" varchar,
  	"note" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "payload"."_tax_center_page_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_eyebrow" varchar,
  	"version_title" varchar,
  	"version_lede" varchar,
  	"version_federal_heading" varchar,
  	"version_states_heading" varchar,
  	"version_body" jsonb,
  	"version__status" "payload"."enum__tax_center_page_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "payload"."security_page" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"eyebrow" varchar,
  	"title" varchar,
  	"lede" varchar,
  	"body" jsonb,
  	"_status" "payload"."enum_security_page_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "payload"."_security_page_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_eyebrow" varchar,
  	"version_title" varchar,
  	"version_lede" varchar,
  	"version_body" jsonb,
  	"version__status" "payload"."enum__security_page_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "payload"."privacy_page" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"eyebrow" varchar,
  	"title" varchar,
  	"lede" varchar,
  	"body" jsonb,
  	"_status" "payload"."enum_privacy_page_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "payload"."_privacy_page_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_eyebrow" varchar,
  	"version_title" varchar,
  	"version_lede" varchar,
  	"version_body" jsonb,
  	"version__status" "payload"."enum__privacy_page_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "payload"."terms_page" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"eyebrow" varchar,
  	"title" varchar,
  	"lede" varchar,
  	"body" jsonb,
  	"_status" "payload"."enum_terms_page_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "payload"."_terms_page_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_eyebrow" varchar,
  	"version_title" varchar,
  	"version_lede" varchar,
  	"version_body" jsonb,
  	"version__status" "payload"."enum__terms_page_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "payload"."disclaimer_page" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"eyebrow" varchar,
  	"title" varchar,
  	"lede" varchar,
  	"body" jsonb,
  	"_status" "payload"."enum_disclaimer_page_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "payload"."_disclaimer_page_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_eyebrow" varchar,
  	"version_title" varchar,
  	"version_lede" varchar,
  	"version_body" jsonb,
  	"version__status" "payload"."enum__disclaimer_page_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "payload"."photo_credits_page_credits" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"creator" varchar,
  	"license" varchar,
  	"license_url" varchar,
  	"source_label" varchar,
  	"source_url" varchar
  );
  
  CREATE TABLE "payload"."photo_credits_page" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"eyebrow" varchar,
  	"title" varchar,
  	"lede" varchar,
  	"body" jsonb,
  	"_status" "payload"."enum_photo_credits_page_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "payload"."_photo_credits_page_v_version_credits" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"creator" varchar,
  	"license" varchar,
  	"license_url" varchar,
  	"source_label" varchar,
  	"source_url" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "payload"."_photo_credits_page_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_eyebrow" varchar,
  	"version_title" varchar,
  	"version_lede" varchar,
  	"version_body" jsonb,
  	"version__status" "payload"."enum__photo_credits_page_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "payload"."site_map_page_firm_links" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"href" varchar
  );
  
  CREATE TABLE "payload"."site_map_page" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"eyebrow" varchar,
  	"title" varchar,
  	"lede" varchar,
  	"firm_heading" varchar,
  	"services_heading" varchar,
  	"all_services_label" varchar,
  	"areas_heading" varchar,
  	"all_areas_label" varchar,
  	"body" jsonb,
  	"_status" "payload"."enum_site_map_page_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "payload"."_site_map_page_v_version_firm_links" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"href" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "payload"."_site_map_page_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_eyebrow" varchar,
  	"version_title" varchar,
  	"version_lede" varchar,
  	"version_firm_heading" varchar,
  	"version_services_heading" varchar,
  	"version_all_services_label" varchar,
  	"version_areas_heading" varchar,
  	"version_all_areas_label" varchar,
  	"version_body" jsonb,
  	"version__status" "payload"."enum__site_map_page_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "payload"."site_settings_header_links" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"href" varchar
  );
  
  CREATE TABLE "payload"."site_settings_footer_links" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"href" varchar
  );
  
  CREATE TABLE "payload"."site_settings_steps" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"body" varchar
  );
  
  CREATE TABLE "payload"."site_settings_faqs" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"question" varchar,
  	"answer" varchar
  );
  
  CREATE TABLE "payload"."site_settings_documents_to_bring" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"detail" varchar
  );
  
  CREATE TABLE "payload"."site_settings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"firm_name" varchar,
  	"firm_legal_name" varchar,
  	"firm_phone" varchar,
  	"firm_email" varchar,
  	"firm_mailing_address" varchar,
  	"firm_city" varchar,
  	"firm_region" varchar,
  	"firm_postal_code" varchar,
  	"firm_facebook" varchar,
  	"firm_instagram" varchar,
  	"header_call_label" varchar,
  	"header_portal_label" varchar,
  	"footer_contact_heading" varchar,
  	"footer_firm_heading" varchar,
  	"sidebar_heading" varchar,
  	"sidebar_button_label" varchar,
  	"process_photo_id" integer,
  	"practice_photo_id" integer,
  	"laura_photo_id" integer,
  	"service_template_includes_heading" varchar,
  	"service_template_closing" jsonb,
  	"area_template_title_template" varchar,
  	"area_template_filing_heading" varchar,
  	"area_template_offer_heading" varchar,
  	"area_template_begin_heading" varchar,
  	"area_template_ready_heading" varchar,
  	"area_template_agency_intro" varchar,
  	"area_template_closing" jsonb,
  	"_status" "payload"."enum_site_settings_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "payload"."_site_settings_v_version_header_links" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"href" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "payload"."_site_settings_v_version_footer_links" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"href" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "payload"."_site_settings_v_version_steps" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"body" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "payload"."_site_settings_v_version_faqs" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"question" varchar,
  	"answer" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "payload"."_site_settings_v_version_documents_to_bring" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"detail" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "payload"."_site_settings_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_firm_name" varchar,
  	"version_firm_legal_name" varchar,
  	"version_firm_phone" varchar,
  	"version_firm_email" varchar,
  	"version_firm_mailing_address" varchar,
  	"version_firm_city" varchar,
  	"version_firm_region" varchar,
  	"version_firm_postal_code" varchar,
  	"version_firm_facebook" varchar,
  	"version_firm_instagram" varchar,
  	"version_header_call_label" varchar,
  	"version_header_portal_label" varchar,
  	"version_footer_contact_heading" varchar,
  	"version_footer_firm_heading" varchar,
  	"version_sidebar_heading" varchar,
  	"version_sidebar_button_label" varchar,
  	"version_process_photo_id" integer,
  	"version_practice_photo_id" integer,
  	"version_laura_photo_id" integer,
  	"version_service_template_includes_heading" varchar,
  	"version_service_template_closing" jsonb,
  	"version_area_template_title_template" varchar,
  	"version_area_template_filing_heading" varchar,
  	"version_area_template_offer_heading" varchar,
  	"version_area_template_begin_heading" varchar,
  	"version_area_template_ready_heading" varchar,
  	"version_area_template_agency_intro" varchar,
  	"version_area_template_closing" jsonb,
  	"version__status" "payload"."enum__site_settings_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  ALTER TABLE "payload"."services_sections_paragraphs" ADD CONSTRAINT "services_sections_paragraphs_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."services_sections"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."services_sections" ADD CONSTRAINT "services_sections_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."services"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."services_includes" ADD CONSTRAINT "services_includes_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."services"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."services" ADD CONSTRAINT "services_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "payload"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."_services_v_version_sections_paragraphs" ADD CONSTRAINT "_services_v_version_sections_paragraphs_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."_services_v_version_sections"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_services_v_version_sections" ADD CONSTRAINT "_services_v_version_sections_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."_services_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_services_v_version_includes" ADD CONSTRAINT "_services_v_version_includes_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."_services_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_services_v" ADD CONSTRAINT "_services_v_parent_id_services_id_fk" FOREIGN KEY ("parent_id") REFERENCES "payload"."services"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."_services_v" ADD CONSTRAINT "_services_v_version_image_id_media_id_fk" FOREIGN KEY ("version_image_id") REFERENCES "payload"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."service_areas" ADD CONSTRAINT "service_areas_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "payload"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."_service_areas_v" ADD CONSTRAINT "_service_areas_v_parent_id_service_areas_id_fk" FOREIGN KEY ("parent_id") REFERENCES "payload"."service_areas"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."_service_areas_v" ADD CONSTRAINT "_service_areas_v_version_image_id_media_id_fk" FOREIGN KEY ("version_image_id") REFERENCES "payload"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."admins_sessions" ADD CONSTRAINT "admins_sessions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."admins"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "payload"."payload_locked_documents"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_services_fk" FOREIGN KEY ("services_id") REFERENCES "payload"."services"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_service_areas_fk" FOREIGN KEY ("service_areas_id") REFERENCES "payload"."service_areas"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "payload"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_admins_fk" FOREIGN KEY ("admins_id") REFERENCES "payload"."admins"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "payload"."payload_preferences"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_admins_fk" FOREIGN KEY ("admins_id") REFERENCES "payload"."admins"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."home_page_reasons" ADD CONSTRAINT "home_page_reasons_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."home_page"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."home_page" ADD CONSTRAINT "home_page_hero_image_id_media_id_fk" FOREIGN KEY ("hero_image_id") REFERENCES "payload"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."home_page_rels" ADD CONSTRAINT "home_page_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "payload"."home_page"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."home_page_rels" ADD CONSTRAINT "home_page_rels_services_fk" FOREIGN KEY ("services_id") REFERENCES "payload"."services"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_home_page_v_version_reasons" ADD CONSTRAINT "_home_page_v_version_reasons_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."_home_page_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_home_page_v" ADD CONSTRAINT "_home_page_v_version_hero_image_id_media_id_fk" FOREIGN KEY ("version_hero_image_id") REFERENCES "payload"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."_home_page_v_rels" ADD CONSTRAINT "_home_page_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "payload"."_home_page_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_home_page_v_rels" ADD CONSTRAINT "_home_page_v_rels_services_fk" FOREIGN KEY ("services_id") REFERENCES "payload"."services"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."tax_center_page_federal_links" ADD CONSTRAINT "tax_center_page_federal_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."tax_center_page"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_tax_center_page_v_version_federal_links" ADD CONSTRAINT "_tax_center_page_v_version_federal_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."_tax_center_page_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."photo_credits_page_credits" ADD CONSTRAINT "photo_credits_page_credits_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."photo_credits_page"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_photo_credits_page_v_version_credits" ADD CONSTRAINT "_photo_credits_page_v_version_credits_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."_photo_credits_page_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."site_map_page_firm_links" ADD CONSTRAINT "site_map_page_firm_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."site_map_page"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_site_map_page_v_version_firm_links" ADD CONSTRAINT "_site_map_page_v_version_firm_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."_site_map_page_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."site_settings_header_links" ADD CONSTRAINT "site_settings_header_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."site_settings_footer_links" ADD CONSTRAINT "site_settings_footer_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."site_settings_steps" ADD CONSTRAINT "site_settings_steps_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."site_settings_faqs" ADD CONSTRAINT "site_settings_faqs_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."site_settings_documents_to_bring" ADD CONSTRAINT "site_settings_documents_to_bring_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."site_settings" ADD CONSTRAINT "site_settings_process_photo_id_media_id_fk" FOREIGN KEY ("process_photo_id") REFERENCES "payload"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."site_settings" ADD CONSTRAINT "site_settings_practice_photo_id_media_id_fk" FOREIGN KEY ("practice_photo_id") REFERENCES "payload"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."site_settings" ADD CONSTRAINT "site_settings_laura_photo_id_media_id_fk" FOREIGN KEY ("laura_photo_id") REFERENCES "payload"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."_site_settings_v_version_header_links" ADD CONSTRAINT "_site_settings_v_version_header_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."_site_settings_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_site_settings_v_version_footer_links" ADD CONSTRAINT "_site_settings_v_version_footer_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."_site_settings_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_site_settings_v_version_steps" ADD CONSTRAINT "_site_settings_v_version_steps_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."_site_settings_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_site_settings_v_version_faqs" ADD CONSTRAINT "_site_settings_v_version_faqs_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."_site_settings_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_site_settings_v_version_documents_to_bring" ADD CONSTRAINT "_site_settings_v_version_documents_to_bring_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "payload"."_site_settings_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_site_settings_v" ADD CONSTRAINT "_site_settings_v_version_process_photo_id_media_id_fk" FOREIGN KEY ("version_process_photo_id") REFERENCES "payload"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."_site_settings_v" ADD CONSTRAINT "_site_settings_v_version_practice_photo_id_media_id_fk" FOREIGN KEY ("version_practice_photo_id") REFERENCES "payload"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."_site_settings_v" ADD CONSTRAINT "_site_settings_v_version_laura_photo_id_media_id_fk" FOREIGN KEY ("version_laura_photo_id") REFERENCES "payload"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "services_sections_paragraphs_order_idx" ON "payload"."services_sections_paragraphs" USING btree ("_order");
  CREATE INDEX "services_sections_paragraphs_parent_id_idx" ON "payload"."services_sections_paragraphs" USING btree ("_parent_id");
  CREATE INDEX "services_sections_order_idx" ON "payload"."services_sections" USING btree ("_order");
  CREATE INDEX "services_sections_parent_id_idx" ON "payload"."services_sections" USING btree ("_parent_id");
  CREATE INDEX "services_includes_order_idx" ON "payload"."services_includes" USING btree ("_order");
  CREATE INDEX "services_includes_parent_id_idx" ON "payload"."services_includes" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "services_slug_idx" ON "payload"."services" USING btree ("slug");
  CREATE INDEX "services_image_idx" ON "payload"."services" USING btree ("image_id");
  CREATE INDEX "services_updated_at_idx" ON "payload"."services" USING btree ("updated_at");
  CREATE INDEX "services_created_at_idx" ON "payload"."services" USING btree ("created_at");
  CREATE INDEX "services__status_idx" ON "payload"."services" USING btree ("_status");
  CREATE INDEX "_services_v_version_sections_paragraphs_order_idx" ON "payload"."_services_v_version_sections_paragraphs" USING btree ("_order");
  CREATE INDEX "_services_v_version_sections_paragraphs_parent_id_idx" ON "payload"."_services_v_version_sections_paragraphs" USING btree ("_parent_id");
  CREATE INDEX "_services_v_version_sections_order_idx" ON "payload"."_services_v_version_sections" USING btree ("_order");
  CREATE INDEX "_services_v_version_sections_parent_id_idx" ON "payload"."_services_v_version_sections" USING btree ("_parent_id");
  CREATE INDEX "_services_v_version_includes_order_idx" ON "payload"."_services_v_version_includes" USING btree ("_order");
  CREATE INDEX "_services_v_version_includes_parent_id_idx" ON "payload"."_services_v_version_includes" USING btree ("_parent_id");
  CREATE INDEX "_services_v_parent_idx" ON "payload"."_services_v" USING btree ("parent_id");
  CREATE INDEX "_services_v_version_version_slug_idx" ON "payload"."_services_v" USING btree ("version_slug");
  CREATE INDEX "_services_v_version_version_image_idx" ON "payload"."_services_v" USING btree ("version_image_id");
  CREATE INDEX "_services_v_version_version_updated_at_idx" ON "payload"."_services_v" USING btree ("version_updated_at");
  CREATE INDEX "_services_v_version_version_created_at_idx" ON "payload"."_services_v" USING btree ("version_created_at");
  CREATE INDEX "_services_v_version_version__status_idx" ON "payload"."_services_v" USING btree ("version__status");
  CREATE INDEX "_services_v_created_at_idx" ON "payload"."_services_v" USING btree ("created_at");
  CREATE INDEX "_services_v_updated_at_idx" ON "payload"."_services_v" USING btree ("updated_at");
  CREATE INDEX "_services_v_latest_idx" ON "payload"."_services_v" USING btree ("latest");
  CREATE INDEX "_services_v_autosave_idx" ON "payload"."_services_v" USING btree ("autosave");
  CREATE UNIQUE INDEX "service_areas_slug_idx" ON "payload"."service_areas" USING btree ("slug");
  CREATE INDEX "service_areas_image_idx" ON "payload"."service_areas" USING btree ("image_id");
  CREATE INDEX "service_areas_updated_at_idx" ON "payload"."service_areas" USING btree ("updated_at");
  CREATE INDEX "service_areas_created_at_idx" ON "payload"."service_areas" USING btree ("created_at");
  CREATE INDEX "service_areas__status_idx" ON "payload"."service_areas" USING btree ("_status");
  CREATE INDEX "_service_areas_v_parent_idx" ON "payload"."_service_areas_v" USING btree ("parent_id");
  CREATE INDEX "_service_areas_v_version_version_slug_idx" ON "payload"."_service_areas_v" USING btree ("version_slug");
  CREATE INDEX "_service_areas_v_version_version_image_idx" ON "payload"."_service_areas_v" USING btree ("version_image_id");
  CREATE INDEX "_service_areas_v_version_version_updated_at_idx" ON "payload"."_service_areas_v" USING btree ("version_updated_at");
  CREATE INDEX "_service_areas_v_version_version_created_at_idx" ON "payload"."_service_areas_v" USING btree ("version_created_at");
  CREATE INDEX "_service_areas_v_version_version__status_idx" ON "payload"."_service_areas_v" USING btree ("version__status");
  CREATE INDEX "_service_areas_v_created_at_idx" ON "payload"."_service_areas_v" USING btree ("created_at");
  CREATE INDEX "_service_areas_v_updated_at_idx" ON "payload"."_service_areas_v" USING btree ("updated_at");
  CREATE INDEX "_service_areas_v_latest_idx" ON "payload"."_service_areas_v" USING btree ("latest");
  CREATE INDEX "_service_areas_v_autosave_idx" ON "payload"."_service_areas_v" USING btree ("autosave");
  CREATE INDEX "media_updated_at_idx" ON "payload"."media" USING btree ("updated_at");
  CREATE INDEX "media_created_at_idx" ON "payload"."media" USING btree ("created_at");
  CREATE UNIQUE INDEX "media_filename_idx" ON "payload"."media" USING btree ("filename");
  CREATE INDEX "media_sizes_card_sizes_card_filename_idx" ON "payload"."media" USING btree ("sizes_card_filename");
  CREATE INDEX "media_sizes_hero_sizes_hero_filename_idx" ON "payload"."media" USING btree ("sizes_hero_filename");
  CREATE INDEX "admins_sessions_order_idx" ON "payload"."admins_sessions" USING btree ("_order");
  CREATE INDEX "admins_sessions_parent_id_idx" ON "payload"."admins_sessions" USING btree ("_parent_id");
  CREATE INDEX "admins_updated_at_idx" ON "payload"."admins" USING btree ("updated_at");
  CREATE INDEX "admins_created_at_idx" ON "payload"."admins" USING btree ("created_at");
  CREATE UNIQUE INDEX "admins_email_idx" ON "payload"."admins" USING btree ("email");
  CREATE UNIQUE INDEX "payload_kv_key_idx" ON "payload"."payload_kv" USING btree ("key");
  CREATE INDEX "payload_locked_documents_global_slug_idx" ON "payload"."payload_locked_documents" USING btree ("global_slug");
  CREATE INDEX "payload_locked_documents_updated_at_idx" ON "payload"."payload_locked_documents" USING btree ("updated_at");
  CREATE INDEX "payload_locked_documents_created_at_idx" ON "payload"."payload_locked_documents" USING btree ("created_at");
  CREATE INDEX "payload_locked_documents_rels_order_idx" ON "payload"."payload_locked_documents_rels" USING btree ("order");
  CREATE INDEX "payload_locked_documents_rels_parent_idx" ON "payload"."payload_locked_documents_rels" USING btree ("parent_id");
  CREATE INDEX "payload_locked_documents_rels_path_idx" ON "payload"."payload_locked_documents_rels" USING btree ("path");
  CREATE INDEX "payload_locked_documents_rels_services_id_idx" ON "payload"."payload_locked_documents_rels" USING btree ("services_id");
  CREATE INDEX "payload_locked_documents_rels_service_areas_id_idx" ON "payload"."payload_locked_documents_rels" USING btree ("service_areas_id");
  CREATE INDEX "payload_locked_documents_rels_media_id_idx" ON "payload"."payload_locked_documents_rels" USING btree ("media_id");
  CREATE INDEX "payload_locked_documents_rels_admins_id_idx" ON "payload"."payload_locked_documents_rels" USING btree ("admins_id");
  CREATE INDEX "payload_preferences_key_idx" ON "payload"."payload_preferences" USING btree ("key");
  CREATE INDEX "payload_preferences_updated_at_idx" ON "payload"."payload_preferences" USING btree ("updated_at");
  CREATE INDEX "payload_preferences_created_at_idx" ON "payload"."payload_preferences" USING btree ("created_at");
  CREATE INDEX "payload_preferences_rels_order_idx" ON "payload"."payload_preferences_rels" USING btree ("order");
  CREATE INDEX "payload_preferences_rels_parent_idx" ON "payload"."payload_preferences_rels" USING btree ("parent_id");
  CREATE INDEX "payload_preferences_rels_path_idx" ON "payload"."payload_preferences_rels" USING btree ("path");
  CREATE INDEX "payload_preferences_rels_admins_id_idx" ON "payload"."payload_preferences_rels" USING btree ("admins_id");
  CREATE INDEX "payload_migrations_updated_at_idx" ON "payload"."payload_migrations" USING btree ("updated_at");
  CREATE INDEX "payload_migrations_created_at_idx" ON "payload"."payload_migrations" USING btree ("created_at");
  CREATE INDEX "home_page_reasons_order_idx" ON "payload"."home_page_reasons" USING btree ("_order");
  CREATE INDEX "home_page_reasons_parent_id_idx" ON "payload"."home_page_reasons" USING btree ("_parent_id");
  CREATE INDEX "home_page_hero_hero_image_idx" ON "payload"."home_page" USING btree ("hero_image_id");
  CREATE INDEX "home_page__status_idx" ON "payload"."home_page" USING btree ("_status");
  CREATE INDEX "home_page_rels_order_idx" ON "payload"."home_page_rels" USING btree ("order");
  CREATE INDEX "home_page_rels_parent_idx" ON "payload"."home_page_rels" USING btree ("parent_id");
  CREATE INDEX "home_page_rels_path_idx" ON "payload"."home_page_rels" USING btree ("path");
  CREATE INDEX "home_page_rels_services_id_idx" ON "payload"."home_page_rels" USING btree ("services_id");
  CREATE INDEX "_home_page_v_version_reasons_order_idx" ON "payload"."_home_page_v_version_reasons" USING btree ("_order");
  CREATE INDEX "_home_page_v_version_reasons_parent_id_idx" ON "payload"."_home_page_v_version_reasons" USING btree ("_parent_id");
  CREATE INDEX "_home_page_v_version_hero_version_hero_image_idx" ON "payload"."_home_page_v" USING btree ("version_hero_image_id");
  CREATE INDEX "_home_page_v_version_version__status_idx" ON "payload"."_home_page_v" USING btree ("version__status");
  CREATE INDEX "_home_page_v_created_at_idx" ON "payload"."_home_page_v" USING btree ("created_at");
  CREATE INDEX "_home_page_v_updated_at_idx" ON "payload"."_home_page_v" USING btree ("updated_at");
  CREATE INDEX "_home_page_v_latest_idx" ON "payload"."_home_page_v" USING btree ("latest");
  CREATE INDEX "_home_page_v_autosave_idx" ON "payload"."_home_page_v" USING btree ("autosave");
  CREATE INDEX "_home_page_v_rels_order_idx" ON "payload"."_home_page_v_rels" USING btree ("order");
  CREATE INDEX "_home_page_v_rels_parent_idx" ON "payload"."_home_page_v_rels" USING btree ("parent_id");
  CREATE INDEX "_home_page_v_rels_path_idx" ON "payload"."_home_page_v_rels" USING btree ("path");
  CREATE INDEX "_home_page_v_rels_services_id_idx" ON "payload"."_home_page_v_rels" USING btree ("services_id");
  CREATE INDEX "about_page__status_idx" ON "payload"."about_page" USING btree ("_status");
  CREATE INDEX "_about_page_v_version_version__status_idx" ON "payload"."_about_page_v" USING btree ("version__status");
  CREATE INDEX "_about_page_v_created_at_idx" ON "payload"."_about_page_v" USING btree ("created_at");
  CREATE INDEX "_about_page_v_updated_at_idx" ON "payload"."_about_page_v" USING btree ("updated_at");
  CREATE INDEX "_about_page_v_latest_idx" ON "payload"."_about_page_v" USING btree ("latest");
  CREATE INDEX "_about_page_v_autosave_idx" ON "payload"."_about_page_v" USING btree ("autosave");
  CREATE INDEX "laura_page__status_idx" ON "payload"."laura_page" USING btree ("_status");
  CREATE INDEX "_laura_page_v_version_version__status_idx" ON "payload"."_laura_page_v" USING btree ("version__status");
  CREATE INDEX "_laura_page_v_created_at_idx" ON "payload"."_laura_page_v" USING btree ("created_at");
  CREATE INDEX "_laura_page_v_updated_at_idx" ON "payload"."_laura_page_v" USING btree ("updated_at");
  CREATE INDEX "_laura_page_v_latest_idx" ON "payload"."_laura_page_v" USING btree ("latest");
  CREATE INDEX "_laura_page_v_autosave_idx" ON "payload"."_laura_page_v" USING btree ("autosave");
  CREATE INDEX "contact_page__status_idx" ON "payload"."contact_page" USING btree ("_status");
  CREATE INDEX "_contact_page_v_version_version__status_idx" ON "payload"."_contact_page_v" USING btree ("version__status");
  CREATE INDEX "_contact_page_v_created_at_idx" ON "payload"."_contact_page_v" USING btree ("created_at");
  CREATE INDEX "_contact_page_v_updated_at_idx" ON "payload"."_contact_page_v" USING btree ("updated_at");
  CREATE INDEX "_contact_page_v_latest_idx" ON "payload"."_contact_page_v" USING btree ("latest");
  CREATE INDEX "_contact_page_v_autosave_idx" ON "payload"."_contact_page_v" USING btree ("autosave");
  CREATE INDEX "services_page__status_idx" ON "payload"."services_page" USING btree ("_status");
  CREATE INDEX "_services_page_v_version_version__status_idx" ON "payload"."_services_page_v" USING btree ("version__status");
  CREATE INDEX "_services_page_v_created_at_idx" ON "payload"."_services_page_v" USING btree ("created_at");
  CREATE INDEX "_services_page_v_updated_at_idx" ON "payload"."_services_page_v" USING btree ("updated_at");
  CREATE INDEX "_services_page_v_latest_idx" ON "payload"."_services_page_v" USING btree ("latest");
  CREATE INDEX "_services_page_v_autosave_idx" ON "payload"."_services_page_v" USING btree ("autosave");
  CREATE INDEX "service_areas_page__status_idx" ON "payload"."service_areas_page" USING btree ("_status");
  CREATE INDEX "_service_areas_page_v_version_version__status_idx" ON "payload"."_service_areas_page_v" USING btree ("version__status");
  CREATE INDEX "_service_areas_page_v_created_at_idx" ON "payload"."_service_areas_page_v" USING btree ("created_at");
  CREATE INDEX "_service_areas_page_v_updated_at_idx" ON "payload"."_service_areas_page_v" USING btree ("updated_at");
  CREATE INDEX "_service_areas_page_v_latest_idx" ON "payload"."_service_areas_page_v" USING btree ("latest");
  CREATE INDEX "_service_areas_page_v_autosave_idx" ON "payload"."_service_areas_page_v" USING btree ("autosave");
  CREATE INDEX "faq_page__status_idx" ON "payload"."faq_page" USING btree ("_status");
  CREATE INDEX "_faq_page_v_version_version__status_idx" ON "payload"."_faq_page_v" USING btree ("version__status");
  CREATE INDEX "_faq_page_v_created_at_idx" ON "payload"."_faq_page_v" USING btree ("created_at");
  CREATE INDEX "_faq_page_v_updated_at_idx" ON "payload"."_faq_page_v" USING btree ("updated_at");
  CREATE INDEX "_faq_page_v_latest_idx" ON "payload"."_faq_page_v" USING btree ("latest");
  CREATE INDEX "_faq_page_v_autosave_idx" ON "payload"."_faq_page_v" USING btree ("autosave");
  CREATE INDEX "resources_page__status_idx" ON "payload"."resources_page" USING btree ("_status");
  CREATE INDEX "_resources_page_v_version_version__status_idx" ON "payload"."_resources_page_v" USING btree ("version__status");
  CREATE INDEX "_resources_page_v_created_at_idx" ON "payload"."_resources_page_v" USING btree ("created_at");
  CREATE INDEX "_resources_page_v_updated_at_idx" ON "payload"."_resources_page_v" USING btree ("updated_at");
  CREATE INDEX "_resources_page_v_latest_idx" ON "payload"."_resources_page_v" USING btree ("latest");
  CREATE INDEX "_resources_page_v_autosave_idx" ON "payload"."_resources_page_v" USING btree ("autosave");
  CREATE INDEX "tax_center_page_federal_links_order_idx" ON "payload"."tax_center_page_federal_links" USING btree ("_order");
  CREATE INDEX "tax_center_page_federal_links_parent_id_idx" ON "payload"."tax_center_page_federal_links" USING btree ("_parent_id");
  CREATE INDEX "tax_center_page__status_idx" ON "payload"."tax_center_page" USING btree ("_status");
  CREATE INDEX "_tax_center_page_v_version_federal_links_order_idx" ON "payload"."_tax_center_page_v_version_federal_links" USING btree ("_order");
  CREATE INDEX "_tax_center_page_v_version_federal_links_parent_id_idx" ON "payload"."_tax_center_page_v_version_federal_links" USING btree ("_parent_id");
  CREATE INDEX "_tax_center_page_v_version_version__status_idx" ON "payload"."_tax_center_page_v" USING btree ("version__status");
  CREATE INDEX "_tax_center_page_v_created_at_idx" ON "payload"."_tax_center_page_v" USING btree ("created_at");
  CREATE INDEX "_tax_center_page_v_updated_at_idx" ON "payload"."_tax_center_page_v" USING btree ("updated_at");
  CREATE INDEX "_tax_center_page_v_latest_idx" ON "payload"."_tax_center_page_v" USING btree ("latest");
  CREATE INDEX "_tax_center_page_v_autosave_idx" ON "payload"."_tax_center_page_v" USING btree ("autosave");
  CREATE INDEX "security_page__status_idx" ON "payload"."security_page" USING btree ("_status");
  CREATE INDEX "_security_page_v_version_version__status_idx" ON "payload"."_security_page_v" USING btree ("version__status");
  CREATE INDEX "_security_page_v_created_at_idx" ON "payload"."_security_page_v" USING btree ("created_at");
  CREATE INDEX "_security_page_v_updated_at_idx" ON "payload"."_security_page_v" USING btree ("updated_at");
  CREATE INDEX "_security_page_v_latest_idx" ON "payload"."_security_page_v" USING btree ("latest");
  CREATE INDEX "_security_page_v_autosave_idx" ON "payload"."_security_page_v" USING btree ("autosave");
  CREATE INDEX "privacy_page__status_idx" ON "payload"."privacy_page" USING btree ("_status");
  CREATE INDEX "_privacy_page_v_version_version__status_idx" ON "payload"."_privacy_page_v" USING btree ("version__status");
  CREATE INDEX "_privacy_page_v_created_at_idx" ON "payload"."_privacy_page_v" USING btree ("created_at");
  CREATE INDEX "_privacy_page_v_updated_at_idx" ON "payload"."_privacy_page_v" USING btree ("updated_at");
  CREATE INDEX "_privacy_page_v_latest_idx" ON "payload"."_privacy_page_v" USING btree ("latest");
  CREATE INDEX "_privacy_page_v_autosave_idx" ON "payload"."_privacy_page_v" USING btree ("autosave");
  CREATE INDEX "terms_page__status_idx" ON "payload"."terms_page" USING btree ("_status");
  CREATE INDEX "_terms_page_v_version_version__status_idx" ON "payload"."_terms_page_v" USING btree ("version__status");
  CREATE INDEX "_terms_page_v_created_at_idx" ON "payload"."_terms_page_v" USING btree ("created_at");
  CREATE INDEX "_terms_page_v_updated_at_idx" ON "payload"."_terms_page_v" USING btree ("updated_at");
  CREATE INDEX "_terms_page_v_latest_idx" ON "payload"."_terms_page_v" USING btree ("latest");
  CREATE INDEX "_terms_page_v_autosave_idx" ON "payload"."_terms_page_v" USING btree ("autosave");
  CREATE INDEX "disclaimer_page__status_idx" ON "payload"."disclaimer_page" USING btree ("_status");
  CREATE INDEX "_disclaimer_page_v_version_version__status_idx" ON "payload"."_disclaimer_page_v" USING btree ("version__status");
  CREATE INDEX "_disclaimer_page_v_created_at_idx" ON "payload"."_disclaimer_page_v" USING btree ("created_at");
  CREATE INDEX "_disclaimer_page_v_updated_at_idx" ON "payload"."_disclaimer_page_v" USING btree ("updated_at");
  CREATE INDEX "_disclaimer_page_v_latest_idx" ON "payload"."_disclaimer_page_v" USING btree ("latest");
  CREATE INDEX "_disclaimer_page_v_autosave_idx" ON "payload"."_disclaimer_page_v" USING btree ("autosave");
  CREATE INDEX "photo_credits_page_credits_order_idx" ON "payload"."photo_credits_page_credits" USING btree ("_order");
  CREATE INDEX "photo_credits_page_credits_parent_id_idx" ON "payload"."photo_credits_page_credits" USING btree ("_parent_id");
  CREATE INDEX "photo_credits_page__status_idx" ON "payload"."photo_credits_page" USING btree ("_status");
  CREATE INDEX "_photo_credits_page_v_version_credits_order_idx" ON "payload"."_photo_credits_page_v_version_credits" USING btree ("_order");
  CREATE INDEX "_photo_credits_page_v_version_credits_parent_id_idx" ON "payload"."_photo_credits_page_v_version_credits" USING btree ("_parent_id");
  CREATE INDEX "_photo_credits_page_v_version_version__status_idx" ON "payload"."_photo_credits_page_v" USING btree ("version__status");
  CREATE INDEX "_photo_credits_page_v_created_at_idx" ON "payload"."_photo_credits_page_v" USING btree ("created_at");
  CREATE INDEX "_photo_credits_page_v_updated_at_idx" ON "payload"."_photo_credits_page_v" USING btree ("updated_at");
  CREATE INDEX "_photo_credits_page_v_latest_idx" ON "payload"."_photo_credits_page_v" USING btree ("latest");
  CREATE INDEX "_photo_credits_page_v_autosave_idx" ON "payload"."_photo_credits_page_v" USING btree ("autosave");
  CREATE INDEX "site_map_page_firm_links_order_idx" ON "payload"."site_map_page_firm_links" USING btree ("_order");
  CREATE INDEX "site_map_page_firm_links_parent_id_idx" ON "payload"."site_map_page_firm_links" USING btree ("_parent_id");
  CREATE INDEX "site_map_page__status_idx" ON "payload"."site_map_page" USING btree ("_status");
  CREATE INDEX "_site_map_page_v_version_firm_links_order_idx" ON "payload"."_site_map_page_v_version_firm_links" USING btree ("_order");
  CREATE INDEX "_site_map_page_v_version_firm_links_parent_id_idx" ON "payload"."_site_map_page_v_version_firm_links" USING btree ("_parent_id");
  CREATE INDEX "_site_map_page_v_version_version__status_idx" ON "payload"."_site_map_page_v" USING btree ("version__status");
  CREATE INDEX "_site_map_page_v_created_at_idx" ON "payload"."_site_map_page_v" USING btree ("created_at");
  CREATE INDEX "_site_map_page_v_updated_at_idx" ON "payload"."_site_map_page_v" USING btree ("updated_at");
  CREATE INDEX "_site_map_page_v_latest_idx" ON "payload"."_site_map_page_v" USING btree ("latest");
  CREATE INDEX "_site_map_page_v_autosave_idx" ON "payload"."_site_map_page_v" USING btree ("autosave");
  CREATE INDEX "site_settings_header_links_order_idx" ON "payload"."site_settings_header_links" USING btree ("_order");
  CREATE INDEX "site_settings_header_links_parent_id_idx" ON "payload"."site_settings_header_links" USING btree ("_parent_id");
  CREATE INDEX "site_settings_footer_links_order_idx" ON "payload"."site_settings_footer_links" USING btree ("_order");
  CREATE INDEX "site_settings_footer_links_parent_id_idx" ON "payload"."site_settings_footer_links" USING btree ("_parent_id");
  CREATE INDEX "site_settings_steps_order_idx" ON "payload"."site_settings_steps" USING btree ("_order");
  CREATE INDEX "site_settings_steps_parent_id_idx" ON "payload"."site_settings_steps" USING btree ("_parent_id");
  CREATE INDEX "site_settings_faqs_order_idx" ON "payload"."site_settings_faqs" USING btree ("_order");
  CREATE INDEX "site_settings_faqs_parent_id_idx" ON "payload"."site_settings_faqs" USING btree ("_parent_id");
  CREATE INDEX "site_settings_documents_to_bring_order_idx" ON "payload"."site_settings_documents_to_bring" USING btree ("_order");
  CREATE INDEX "site_settings_documents_to_bring_parent_id_idx" ON "payload"."site_settings_documents_to_bring" USING btree ("_parent_id");
  CREATE INDEX "site_settings_process_photo_idx" ON "payload"."site_settings" USING btree ("process_photo_id");
  CREATE INDEX "site_settings_practice_photo_idx" ON "payload"."site_settings" USING btree ("practice_photo_id");
  CREATE INDEX "site_settings_laura_photo_idx" ON "payload"."site_settings" USING btree ("laura_photo_id");
  CREATE INDEX "site_settings__status_idx" ON "payload"."site_settings" USING btree ("_status");
  CREATE INDEX "_site_settings_v_version_header_links_order_idx" ON "payload"."_site_settings_v_version_header_links" USING btree ("_order");
  CREATE INDEX "_site_settings_v_version_header_links_parent_id_idx" ON "payload"."_site_settings_v_version_header_links" USING btree ("_parent_id");
  CREATE INDEX "_site_settings_v_version_footer_links_order_idx" ON "payload"."_site_settings_v_version_footer_links" USING btree ("_order");
  CREATE INDEX "_site_settings_v_version_footer_links_parent_id_idx" ON "payload"."_site_settings_v_version_footer_links" USING btree ("_parent_id");
  CREATE INDEX "_site_settings_v_version_steps_order_idx" ON "payload"."_site_settings_v_version_steps" USING btree ("_order");
  CREATE INDEX "_site_settings_v_version_steps_parent_id_idx" ON "payload"."_site_settings_v_version_steps" USING btree ("_parent_id");
  CREATE INDEX "_site_settings_v_version_faqs_order_idx" ON "payload"."_site_settings_v_version_faqs" USING btree ("_order");
  CREATE INDEX "_site_settings_v_version_faqs_parent_id_idx" ON "payload"."_site_settings_v_version_faqs" USING btree ("_parent_id");
  CREATE INDEX "_site_settings_v_version_documents_to_bring_order_idx" ON "payload"."_site_settings_v_version_documents_to_bring" USING btree ("_order");
  CREATE INDEX "_site_settings_v_version_documents_to_bring_parent_id_idx" ON "payload"."_site_settings_v_version_documents_to_bring" USING btree ("_parent_id");
  CREATE INDEX "_site_settings_v_version_version_process_photo_idx" ON "payload"."_site_settings_v" USING btree ("version_process_photo_id");
  CREATE INDEX "_site_settings_v_version_version_practice_photo_idx" ON "payload"."_site_settings_v" USING btree ("version_practice_photo_id");
  CREATE INDEX "_site_settings_v_version_version_laura_photo_idx" ON "payload"."_site_settings_v" USING btree ("version_laura_photo_id");
  CREATE INDEX "_site_settings_v_version_version__status_idx" ON "payload"."_site_settings_v" USING btree ("version__status");
  CREATE INDEX "_site_settings_v_created_at_idx" ON "payload"."_site_settings_v" USING btree ("created_at");
  CREATE INDEX "_site_settings_v_updated_at_idx" ON "payload"."_site_settings_v" USING btree ("updated_at");
  CREATE INDEX "_site_settings_v_latest_idx" ON "payload"."_site_settings_v" USING btree ("latest");
  CREATE INDEX "_site_settings_v_autosave_idx" ON "payload"."_site_settings_v" USING btree ("autosave");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "payload"."services_sections_paragraphs" CASCADE;
  DROP TABLE "payload"."services_sections" CASCADE;
  DROP TABLE "payload"."services_includes" CASCADE;
  DROP TABLE "payload"."services" CASCADE;
  DROP TABLE "payload"."_services_v_version_sections_paragraphs" CASCADE;
  DROP TABLE "payload"."_services_v_version_sections" CASCADE;
  DROP TABLE "payload"."_services_v_version_includes" CASCADE;
  DROP TABLE "payload"."_services_v" CASCADE;
  DROP TABLE "payload"."service_areas" CASCADE;
  DROP TABLE "payload"."_service_areas_v" CASCADE;
  DROP TABLE "payload"."media" CASCADE;
  DROP TABLE "payload"."admins_sessions" CASCADE;
  DROP TABLE "payload"."admins" CASCADE;
  DROP TABLE "payload"."payload_kv" CASCADE;
  DROP TABLE "payload"."payload_locked_documents" CASCADE;
  DROP TABLE "payload"."payload_locked_documents_rels" CASCADE;
  DROP TABLE "payload"."payload_preferences" CASCADE;
  DROP TABLE "payload"."payload_preferences_rels" CASCADE;
  DROP TABLE "payload"."payload_migrations" CASCADE;
  DROP TABLE "payload"."home_page_reasons" CASCADE;
  DROP TABLE "payload"."home_page" CASCADE;
  DROP TABLE "payload"."home_page_rels" CASCADE;
  DROP TABLE "payload"."_home_page_v_version_reasons" CASCADE;
  DROP TABLE "payload"."_home_page_v" CASCADE;
  DROP TABLE "payload"."_home_page_v_rels" CASCADE;
  DROP TABLE "payload"."about_page" CASCADE;
  DROP TABLE "payload"."_about_page_v" CASCADE;
  DROP TABLE "payload"."laura_page" CASCADE;
  DROP TABLE "payload"."_laura_page_v" CASCADE;
  DROP TABLE "payload"."contact_page" CASCADE;
  DROP TABLE "payload"."_contact_page_v" CASCADE;
  DROP TABLE "payload"."services_page" CASCADE;
  DROP TABLE "payload"."_services_page_v" CASCADE;
  DROP TABLE "payload"."service_areas_page" CASCADE;
  DROP TABLE "payload"."_service_areas_page_v" CASCADE;
  DROP TABLE "payload"."faq_page" CASCADE;
  DROP TABLE "payload"."_faq_page_v" CASCADE;
  DROP TABLE "payload"."resources_page" CASCADE;
  DROP TABLE "payload"."_resources_page_v" CASCADE;
  DROP TABLE "payload"."tax_center_page_federal_links" CASCADE;
  DROP TABLE "payload"."tax_center_page" CASCADE;
  DROP TABLE "payload"."_tax_center_page_v_version_federal_links" CASCADE;
  DROP TABLE "payload"."_tax_center_page_v" CASCADE;
  DROP TABLE "payload"."security_page" CASCADE;
  DROP TABLE "payload"."_security_page_v" CASCADE;
  DROP TABLE "payload"."privacy_page" CASCADE;
  DROP TABLE "payload"."_privacy_page_v" CASCADE;
  DROP TABLE "payload"."terms_page" CASCADE;
  DROP TABLE "payload"."_terms_page_v" CASCADE;
  DROP TABLE "payload"."disclaimer_page" CASCADE;
  DROP TABLE "payload"."_disclaimer_page_v" CASCADE;
  DROP TABLE "payload"."photo_credits_page_credits" CASCADE;
  DROP TABLE "payload"."photo_credits_page" CASCADE;
  DROP TABLE "payload"."_photo_credits_page_v_version_credits" CASCADE;
  DROP TABLE "payload"."_photo_credits_page_v" CASCADE;
  DROP TABLE "payload"."site_map_page_firm_links" CASCADE;
  DROP TABLE "payload"."site_map_page" CASCADE;
  DROP TABLE "payload"."_site_map_page_v_version_firm_links" CASCADE;
  DROP TABLE "payload"."_site_map_page_v" CASCADE;
  DROP TABLE "payload"."site_settings_header_links" CASCADE;
  DROP TABLE "payload"."site_settings_footer_links" CASCADE;
  DROP TABLE "payload"."site_settings_steps" CASCADE;
  DROP TABLE "payload"."site_settings_faqs" CASCADE;
  DROP TABLE "payload"."site_settings_documents_to_bring" CASCADE;
  DROP TABLE "payload"."site_settings" CASCADE;
  DROP TABLE "payload"."_site_settings_v_version_header_links" CASCADE;
  DROP TABLE "payload"."_site_settings_v_version_footer_links" CASCADE;
  DROP TABLE "payload"."_site_settings_v_version_steps" CASCADE;
  DROP TABLE "payload"."_site_settings_v_version_faqs" CASCADE;
  DROP TABLE "payload"."_site_settings_v_version_documents_to_bring" CASCADE;
  DROP TABLE "payload"."_site_settings_v" CASCADE;
  DROP TYPE "payload"."enum_services_status";
  DROP TYPE "payload"."enum__services_v_version_status";
  DROP TYPE "payload"."enum_service_areas_status";
  DROP TYPE "payload"."enum__service_areas_v_version_status";
  DROP TYPE "payload"."enum_admins_role";
  DROP TYPE "payload"."enum_home_page_status";
  DROP TYPE "payload"."enum__home_page_v_version_status";
  DROP TYPE "payload"."enum_about_page_status";
  DROP TYPE "payload"."enum__about_page_v_version_status";
  DROP TYPE "payload"."enum_laura_page_status";
  DROP TYPE "payload"."enum__laura_page_v_version_status";
  DROP TYPE "payload"."enum_contact_page_status";
  DROP TYPE "payload"."enum__contact_page_v_version_status";
  DROP TYPE "payload"."enum_services_page_status";
  DROP TYPE "payload"."enum__services_page_v_version_status";
  DROP TYPE "payload"."enum_service_areas_page_status";
  DROP TYPE "payload"."enum__service_areas_page_v_version_status";
  DROP TYPE "payload"."enum_faq_page_status";
  DROP TYPE "payload"."enum__faq_page_v_version_status";
  DROP TYPE "payload"."enum_resources_page_status";
  DROP TYPE "payload"."enum__resources_page_v_version_status";
  DROP TYPE "payload"."enum_tax_center_page_status";
  DROP TYPE "payload"."enum__tax_center_page_v_version_status";
  DROP TYPE "payload"."enum_security_page_status";
  DROP TYPE "payload"."enum__security_page_v_version_status";
  DROP TYPE "payload"."enum_privacy_page_status";
  DROP TYPE "payload"."enum__privacy_page_v_version_status";
  DROP TYPE "payload"."enum_terms_page_status";
  DROP TYPE "payload"."enum__terms_page_v_version_status";
  DROP TYPE "payload"."enum_disclaimer_page_status";
  DROP TYPE "payload"."enum__disclaimer_page_v_version_status";
  DROP TYPE "payload"."enum_photo_credits_page_status";
  DROP TYPE "payload"."enum__photo_credits_page_v_version_status";
  DROP TYPE "payload"."enum_site_map_page_status";
  DROP TYPE "payload"."enum__site_map_page_v_version_status";
  DROP TYPE "payload"."enum_site_settings_status";
  DROP TYPE "payload"."enum__site_settings_v_version_status";`)
}
