"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canManageAccess, type StaffAccess } from "@/lib/access";
import { requireProfile } from "@/lib/auth";
import { getStore } from "@/lib/store";

const staffAccessSchema = z.object({
  documents: z.boolean(),
  signedForms: z.boolean(),
  intake: z.boolean(),
  identity: z.boolean(),
  billing: z.boolean(),
}) satisfies z.ZodType<StaffAccess>;

const updateSchema = z.object({ id: z.string().min(1), access: staffAccessSchema });

function revalidateAccess() {
  revalidatePath("/settings/security");
  revalidatePath("/settings/teammates");
  revalidatePath("/contacts", "layout");
  revalidatePath("/returns", "layout");
}

export async function saveStaffAccessAction(input: { id: string; access: StaffAccess }): Promise<{ error: string | null }> {
  const actor = await requireProfile("staff");
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return { error: "Those access settings could not be read." };
  const store = getStore();
  const target = await store.getProfile(parsed.data.id);
  if (!target || !canManageAccess(actor, target)) return { error: "Only an owner or admin can change what a Staff teammate sees." };
  const saved = await store.updateStaffAccess(target.id, parsed.data.access);
  if (!saved) return { error: "That teammate is no longer on the desk." };
  revalidateAccess();
  return { error: null };
}

export async function saveDefaultStaffAccessAction(input: StaffAccess): Promise<{ error: string | null }> {
  const actor = await requireProfile("staff");
  if (!canManageAccess(actor)) return { error: "Only an owner or admin can change the default for new staff." };
  const parsed = staffAccessSchema.safeParse(input);
  if (!parsed.success) return { error: "Those access settings could not be read." };
  await getStore().saveDefaultStaffAccess(parsed.data);
  revalidateAccess();
  return { error: null };
}
