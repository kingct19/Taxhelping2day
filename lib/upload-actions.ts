"use server";

import { requireProfile } from "@/lib/auth";
import { getStore } from "@/lib/store";

export async function prepareUploads(count: number): Promise<{ path: string; url: string }[] | null> {
  const profile = await requireProfile();
  if (!Number.isInteger(count) || count < 1 || count > 10) return null;
  const store = getStore();
  const first = await store.stageUpload(profile.id);
  if (!first) return null;
  const rest = await Promise.all(Array.from({ length: count - 1 }, () => store.stageUpload(profile.id)));
  return [first, ...rest.filter((slot): slot is { path: string; url: string } => slot !== null)];
}
