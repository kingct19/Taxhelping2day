"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isOwnerOrAdmin } from "@/lib/access";
import { requireOwnerOrAdmin, requireProfile } from "@/lib/auth";
import { builderConfigured, templateRole, type RemoteTemplate } from "@/lib/docuseal-builder";
import { packetDb, signingApi, signingConfigured } from "@/lib/docuseal";
import { addPracticeDocumentsToDocuseal } from "@/lib/practice-documents";
import { engagementLetterTitle } from "@/lib/engagement-letter";
import { taxpayerTypeLabel } from "@/lib/types";
import { revalidateSigning, sendLoadedSmartdoc, signLink, type CreatedSigner, type SendableTemplate, type SendResult } from "@/lib/smartdoc-delivery";
import { getStore } from "@/lib/store";

const uuidPattern = /^[0-9a-f-]{36}$/i;

export async function sendEngagement(profileId: string, returnId: string) {
  await requireProfile("staff");
  const db = packetDb();
  if (!db || !signingConfigured()) throw new Error("Configure the approved engagement template first.");
  const store = getStore();
  const [client, returns] = await Promise.all([store.getProfile(profileId), store.listReturns(profileId)]);
  const item = returns.find((row) => row.id === returnId);
  if (!item || client?.role !== "client") throw new Error("Return unavailable.");
  const template = Number(process.env.DOCUSEAL_ENGAGEMENT_TEMPLATE_ID);
  const { data: packet, error } = await db.from("signing_packets").insert({
    return_id: returnId,
    template_id: template,
    recipient: client.email,
    sent_at: new Date().toISOString(),
  }).select("id").single();
  if (error?.code === "23505") return;
  if (error) throw error;
  try {
    const signers = await signingApi("/submissions", {
      template_id: template,
      send_email: true,
      message: {
        subject: engagementLetterTitle({
          name: client.name,
          year: item.taxYear,
          type: taxpayerTypeLabel(item.taxpayerType).toLowerCase(),
          entity: item.entity,
        }),
      },
      submitters: [{
        role: process.env.DOCUSEAL_SIGNER_ROLE,
        name: client.name,
        email: client.email,
        external_id: packet.id,
        values: { "Taxpayer name": item.entity, "Tax year": String(item.taxYear) },
      }],
    });
    const signer = (signers as CreatedSigner[])[0];
    const id = signer?.submission_id;
    if (!Number.isSafeInteger(id)) throw new Error("Unconfirmed submission.");
    const link = signLink(signer);
    const update = await db.from("signing_packets").update({
      submission_id: id,
      status: "pending",
      ...(link ? { sign_url: link } : {}),
    }).eq("id", packet.id).eq("status", "creating");
    if (update.error) throw update.error;
  } catch {
    const result = await db.from("signing_packets").update({ status: "Verify in DocuSeal" }).eq("id", packet.id).eq("status", "creating");
    if (result.error) throw result.error;
  }
  revalidateSigning(profileId, returnId);
}

export async function createSmartdoc(formData: FormData) {
  await requireOwnerOrAdmin();
  const name = String(formData.get("name") ?? "").trim();
  if (!name || name.length > 120) throw new Error("Name the document.");
  const db = packetDb();
  if (!db || !builderConfigured()) throw new Error("Configure DocuSeal before creating a document.");
  const { data, error } = await db.from("signing_templates").insert({ name }).select("id").single();
  if (error) throw error;
  revalidatePath("/smartdocs");
  revalidatePath("/settings/assignments");
  redirect(`/smartdocs/${data.id}`);
}

export async function recordSavedTemplate(templateRef: string, docusealId: number): Promise<{ error?: string }> {
  const editor = await requireProfile("staff");
  if (!isOwnerOrAdmin(editor)) return { error: "Only an owner or admin can change practice documents." };
  const db = packetDb();
  if (!db || !builderConfigured()) return { error: "Configure DocuSeal before saving a document." };
  if (!uuidPattern.test(templateRef) || !Number.isSafeInteger(docusealId) || docusealId <= 0) {
    return { error: "DocuSeal did not return a template." };
  }
  const existing = await db.from("signing_templates").select("id,docuseal_template_id").eq("id", templateRef).maybeSingle();
  if (existing.error) return { error: "Could not store the template." };
  if (!existing.data) return { error: "Document not found." };
  let remote: RemoteTemplate;
  try {
    remote = await signingApi(`/templates/${docusealId}`);
  } catch {
    return { error: "DocuSeal did not confirm the template." };
  }
  const external = String(remote.external_id ?? "").toLowerCase();
  const owned = external === templateRef.toLowerCase() || existing.data.docuseal_template_id === docusealId;
  if (!owned) return { error: "This template does not belong to the firm." };
  if (existing.data.docuseal_template_id === docusealId) return {};
  const name = remote.name?.trim();
  const { error } = await db.from("signing_templates").update({
    docuseal_template_id: docusealId,
    signer_role: templateRole(remote, "First Party"),
    ...(name ? { name } : {}),
    updated_at: new Date().toISOString(),
  }).eq("id", templateRef);
  if (error) return { error: "Could not store the template." };
  revalidatePath("/smartdocs");
  revalidatePath("/settings/assignments");
  return {};
}

export async function setSmartdocArchived(templateRef: string, archived: boolean) {
  await requireOwnerOrAdmin();
  const db = packetDb();
  if (!db || !uuidPattern.test(templateRef)) throw new Error("Document not found.");
  const { error } = await db.from("signing_templates").update({
    archived_at: archived ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  }).eq("id", templateRef);
  if (error) throw error;
  revalidatePath("/smartdocs");
  revalidatePath("/settings/assignments");
}

function sendFailure(error: unknown) {
  return error instanceof Error && error.message ? error.message : "Could not send the document.";
}

async function deliverSmartdoc(templateRef: string, profileId: string, returnId: string): Promise<SendResult> {
  await requireProfile("staff");
  const db = packetDb();
  if (!db || !process.env.DOCUSEAL_API_KEY) return { error: "Configure DocuSeal before sending." };
  if (!uuidPattern.test(templateRef)) return { error: "Document not found." };
  const templateResult = await db.from("signing_templates").select("id,docuseal_template_id,signer_role,archived_at,kind").eq("id", templateRef).maybeSingle();
  if (templateResult.error) throw templateResult.error;
  const template = templateResult.data as SendableTemplate | null;
  if (!template?.docuseal_template_id) return { error: "Save the document in the builder before sending it." };
  if (template.archived_at) return { error: "Restore the document before sending it." };
  return sendLoadedSmartdoc(template, profileId, returnId);
}

export async function publishPracticeDocuments(): Promise<{ error: string | null }> {
  const editor = await requireProfile("staff");
  if (!isOwnerOrAdmin(editor)) return { error: "Only an owner or admin can change practice documents." };
  try {
    const result = await addPracticeDocumentsToDocuseal();
    revalidatePath("/smartdocs");
    revalidatePath("/settings/assignments");
    return { error: result.error };
  } catch (error) {
    return { error: sendFailure(error) };
  }
}

export async function sendSmartdoc(templateRef: string, form: FormData): Promise<SendResult> {
  const profileId = String(form.get("profileId") ?? "");
  const returnId = String(form.get("returnId") ?? "");
  try {
    return await deliverSmartdoc(templateRef, profileId, returnId);
  } catch (error) {
    return { error: sendFailure(error) };
  }
}

export async function sendSmartdocToReturn(profileId: string, returnId: string, form: FormData): Promise<SendResult> {
  const templateRef = String(form.get("template") ?? "");
  try {
    return await deliverSmartdoc(templateRef, profileId, returnId);
  } catch (error) {
    return { error: sendFailure(error) };
  }
}

export async function setEngagementTemplate(templateRef: string) {
  await requireOwnerOrAdmin();
  const db = packetDb();
  if (!db || !uuidPattern.test(templateRef)) throw new Error("Document not found.");
  const templateResult = await db.from("signing_templates").select("id,docuseal_template_id,archived_at").eq("id", templateRef).maybeSingle();
  if (templateResult.error) throw templateResult.error;
  const template = templateResult.data;
  if (!template?.docuseal_template_id) throw new Error("Save the document in the builder before using it as the engagement letter.");
  if (template.archived_at) throw new Error("Restore the document before using it as the engagement letter.");
  const now = new Date().toISOString();
  const clear = await db.from("signing_templates").update({ kind: null, updated_at: now }).eq("kind", "engagement");
  if (clear.error) throw clear.error;
  const marked = await db.from("signing_templates").update({ kind: "engagement", updated_at: now }).eq("id", templateRef);
  if (marked.error) throw marked.error;
  revalidatePath("/smartdocs");
  revalidatePath("/settings/assignments");
  revalidatePath("/contacts");
}

export async function prepareEngagementLetter(profileId: string, formData: FormData): Promise<SendResult> {
  try {
    await requireProfile("staff");
    const returnId = String(formData.get("returnId") ?? "");
    const templateRef = String(formData.get("template") ?? "");
    if (!uuidPattern.test(templateRef)) return { error: "Choose the engagement letter in Smartdocs." };
    const db = packetDb();
    if (!db) return { error: "Configure DocuSeal before sending." };
    const existing = await db.from("signing_packets").select("status").eq("return_id", returnId).eq("template_ref", templateRef);
    if (existing.error) throw existing.error;
    const open = ((existing.data ?? []) as { status: string }[]).some((packet) => packet.status !== "completed");
    if (!open) {
      await setEngagementTemplate(templateRef);
      const sent = await deliverSmartdoc(templateRef, profileId, returnId);
      if (sent.error) return sent;
    }
    revalidatePath(`/contacts/${profileId}`);
    revalidatePath("/portal");
    revalidatePath("/portal/engagement");
    return { error: null };
  } catch (error) {
    return { error: sendFailure(error) };
  }
}
