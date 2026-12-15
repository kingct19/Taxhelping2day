"use server";

import { revalidatePath } from "next/cache";
import { requireOwnerOrAdmin } from "@/lib/auth";
import { maxSavedReplies, parseSavedReplies, type SavedReply } from "@/lib/saved-replies";
import { getStore } from "@/lib/store";

export async function saveSavedRepliesAction(input: SavedReply[]): Promise<{ error: string | null }> {
  await requireOwnerOrAdmin();
  if (!Array.isArray(input) || input.length > maxSavedReplies) return { error: `Keep it to ${maxSavedReplies} saved replies.` };
  const replies = parseSavedReplies(input);
  if (!replies || replies.length !== input.length) return { error: "Every saved reply needs a title and a message." };
  await getStore().saveSavedReplies(replies);
  revalidatePath("/settings/saved-replies");
  revalidatePath("/inbox");
  return { error: null };
}
