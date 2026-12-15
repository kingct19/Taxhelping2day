"use server";

import { revalidatePath } from "next/cache";
import { assignmentsError, autoSignForDocuments, parseAssignments, type PracticeAssignments } from "@/lib/assignments";
import { isOwnerOrAdmin } from "@/lib/access";
import { requireProfile } from "@/lib/auth";
import { listSendableSmartdocs } from "@/lib/smartdoc-delivery";
import { getStore } from "@/lib/store";
import { isActiveStaff } from "@/lib/teammates";

export async function saveAssignmentsAction(input: PracticeAssignments): Promise<{ error: string | null }> {
  const actor = await requireProfile("staff");
  if (!isOwnerOrAdmin(actor)) return { error: "Only an owner or admin can change assignments." };
  const parsed = parseAssignments(input);
  if (!parsed) return { error: "Enter the firm signer's name and email." };
  const store = getStore();
  const [profiles, signature, documents] = await Promise.all([store.listProfiles(), store.readRepresentativeSignature(), listSendableSmartdocs()]);
  const signable = documents.filter((document) => document.kind !== "payment");
  const assignments: PracticeAssignments = { ...parsed, autoSign: autoSignForDocuments(parsed.autoSign, signable) };
  const teammates = profiles.filter((person) => isActiveStaff(person)).map((person) => person.id);
  const error = assignmentsError(assignments, teammates, Boolean(signature), signable.map((document) => document.id));
  if (error) return { error };
  await store.saveAssignments(assignments);
  revalidatePath("/settings/assignments");
  revalidatePath("/settings/automations");
  return { error: null };
}
