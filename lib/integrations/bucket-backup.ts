import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createDriveFolder, listDriveChildren, uploadLargeDriveFile } from "@/lib/integrations/google";
import { mapLimit } from "@/lib/map-limit";

export const bucketMirrorName = "portal-files";
const bucket = "portal-files";

export type BucketFile = { path: string; updatedAt: string; contentType: string };

export function backupName(file: Pick<BucketFile, "path" | "updatedAt">): string {
  return `${encodeURIComponent(file.path)}~${file.updatedAt.replace(/\D/g, "")}`;
}

export function restorePath(name: string): string | null {
  const split = name.lastIndexOf("~");
  if (split <= 0) return null;
  try {
    return decodeURIComponent(name.slice(0, split));
  } catch {
    return null;
  }
}

export async function listBucket(client: SupabaseClient, prefix = ""): Promise<BucketFile[]> {
  const files: BucketFile[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await client.storage.from(bucket).list(prefix, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(error.message);
    for (const item of data ?? []) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) {
        files.push(...await listBucket(client, path));
        continue;
      }
      const mimetype = (item.metadata as { mimetype?: unknown } | null)?.mimetype;
      files.push({
        path,
        updatedAt: item.updated_at ?? item.created_at ?? "",
        contentType: typeof mimetype === "string" && mimetype ? mimetype : "application/octet-stream",
      });
    }
    if ((data ?? []).length < 1000) return files;
  }
}

function storageClient(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
}

export async function exportBucket(targetId: string, deadline: number): Promise<{ uploaded: number; remaining: number } | null> {
  const client = storageClient();
  if (!client) return null;
  const top = await listDriveChildren(targetId);
  const mirror = top.find((child) => child.folder && child.name === bucketMirrorName) ?? await createDriveFolder(targetId, bucketMirrorName);
  const saved = new Set((await listDriveChildren(mirror.id)).map((child) => child.name));
  const missing = (await listBucket(client)).filter((file) => !saved.has(backupName(file)));
  const done = await mapLimit(missing, 4, async (file) => {
    if (Date.now() > deadline) return false;
    const { data, error } = await client.storage.from(bucket).download(file.path);
    if (error || !data) throw new Error(`Could not read ${file.path} from storage: ${error?.message ?? "no data"}`);
    await uploadLargeDriveFile(mirror.id, backupName(file), file.contentType, Buffer.from(await data.arrayBuffer()));
    return true;
  });
  const uploaded = done.filter(Boolean).length;
  return { uploaded, remaining: missing.length - uploaded };
}
