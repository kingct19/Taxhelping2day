"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";
import { parseNotificationPrefs, type NotificationPrefs } from "@/lib/notification-prefs";
import { getStore } from "@/lib/store";

export async function saveNotificationPrefsAction(input: NotificationPrefs): Promise<{ error: string | null }> {
  const staff = await requireProfile("staff");
  try {
    await getStore().saveNotificationPrefs(staff.id, parseNotificationPrefs(input));
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not save notifications." };
  }
  revalidatePath("/settings/notifications");
  return { error: null };
}
