export const siteContentTag = "site-content";

export function cmsConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.PAYLOAD_SECRET);
}

export function supabaseUrl(): string | null {
  return process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? null;
}

export function cmsMediaBucket(): string {
  return process.env.CMS_MEDIA_BUCKET || "site-media";
}

export function cmsStorageConfigured(): boolean {
  return Boolean(process.env.CMS_S3_ENDPOINT && process.env.CMS_S3_ACCESS_KEY_ID && process.env.CMS_S3_SECRET_ACCESS_KEY && supabaseUrl());
}

export function cmsMediaPublicUrl(key: string): string {
  return `${supabaseUrl()}/storage/v1/object/public/${cmsMediaBucket()}/${key}`;
}
