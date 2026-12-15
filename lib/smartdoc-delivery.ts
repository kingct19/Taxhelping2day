import "server-only";

import { revalidatePath } from "next/cache";
import { packetDb, signingApi } from "@/lib/docuseal";
import { templateFieldNames, templateRole, type RemoteTemplate } from "@/lib/docuseal-builder";
import { intakeBlocker } from "@/lib/engagement";
import { engagementLetterTitle } from "@/lib/engagement-letter";
import { signsAutomatically } from "@/lib/assignments";
import { firmStampFields, signatureFingerprint, type FirmTemplate } from "@/lib/firm-autosign";
import { letterServices } from "@/lib/letter-services";
import { letterBeforeIntake } from "@/lib/practice";
import { bothPartyDocument, bothPartyDocuments, documentApplies, type BothPartyKind } from "@/lib/practice-smartdocs";
import { requestThreads } from "@/lib/request-thread";
import { engagementHasTaxReturn } from "@/lib/return-workflow";
import { prefillValues } from "@/lib/smartdoc-prefill";
import { reportError } from "@/lib/monitoring";
import { getStore } from "@/lib/store";
import { isActiveStaff } from "@/lib/teammates";
import { taxpayerTypeLabel } from "@/lib/types";

export type SendResult = { error: string | null };

export type CreatedSigner = { submission_id?: number; slug?: string; embed_src?: string };

export type SendableTemplate = {
  id: string;
  docuseal_template_id: number | null;
  signer_role: string;
  archived_at: string | null;
  kind: string | null;
};

export function signLink(signer: CreatedSigner | undefined) {
  const embed = signer?.embed_src;
  if (typeof embed === "string") {
    try {
      const url = new URL(embed);
      if (url.protocol === "https:" && (url.hostname === "docuseal.com" || url.hostname.endsWith(".docuseal.com"))) {
        return url.toString();
      }
    } catch {
      return null;
    }
  }
  const slug = signer?.slug;
  if (typeof slug === "string" && /^[A-Za-z0-9_-]{6,}$/.test(slug)) return `https://docuseal.com/s/${slug}`;
  return null;
}

export function revalidateSigning(profileId: string, returnId: string, templateRef?: string) {
  try {
    revalidatePath("/smartdocs");
    revalidatePath("/portal");
    revalidatePath("/portal/engagement");
    revalidatePath("/portal/signatures");
    revalidatePath(`/contacts/${profileId}`);
    revalidatePath(`/returns/${profileId}/${returnId}`);
    if (templateRef) {
      revalidatePath(`/smartdocs/${templateRef}`);
      revalidatePath(`/smartdocs/${templateRef}/completions`);
    }
  } catch {
    // The first seed can send while Settings is rendering, where revalidatePath is refused.
  }
}

export async function sendLoadedSmartdoc(template: SendableTemplate, profileId: string, returnId: string): Promise<SendResult> {
  const db = packetDb();
  if (!db || !process.env.DOCUSEAL_API_KEY || !template.docuseal_template_id) return { error: "Configure DocuSeal before sending." };
  const store = getStore();
  const [client, returns, assignments] = await Promise.all([store.getProfile(profileId), store.listReturns(profileId), store.getAssignments()]);
  const item = returns.find((row) => row.id === returnId);
  if (!item || client?.role !== "client") return { error: "Choose a client and a return." };
  const engagement = template.kind === "engagement";
  const workflow = engagement ? (await store.listTeamReturns(profileId)).find((row) => row.id === returnId && row.profileId === profileId) : undefined;
  if (engagement && !letterBeforeIntake()) {
    const catalog = await store.getFilingCatalog();
    if (!workflow || workflow.stage === "lead" || workflow.stage === "onboarding") {
      return { error: "Finish the document review before sending the engagement letter." };
    }
    if (workflow.stage === "documents") {
      const messages = await store.listMessages(profileId);
      const threads = requestThreads(messages.filter((row) => row.returnId === returnId));
      const intake = intakeBlocker(workflow.filingTypeId || workflow.taxpayerType, threads, workflow.desk, "sending the engagement letter", catalog);
      if (intake) return { error: intake };
    }
  }
  let remote: RemoteTemplate | null = null;
  try {
    remote = await signingApi(`/templates/${template.docuseal_template_id}`);
  } catch (error) {
    reportError("DocuSeal template lookup failed", error);
    remote = null;
  }
  const party = bothPartyDocument(template.kind);
  const roles = (remote?.submitters ?? []).map((person) => person.name?.trim()).filter((name): name is string => Boolean(name));
  const clientRole = party && roles.includes(party.clientRole)
    ? party.clientRole
    : remote ? templateRole(remote, party?.clientRole ?? template.signer_role) : (party?.clientRole ?? template.signer_role);
  const selected = signsAutomatically(assignments.autoSign, template);
  const others = roles.filter((name) => name !== clientRole);
  if (selected && !party && others.length > 1) return { error: "This document has more than one signature besides the client's, so it cannot be signed automatically." };
  const firmRole = party
    ? roles.find((name) => name !== clientRole) ?? party.firmRole
    : selected && others.length === 1 ? others[0] : null;
  if (selected && !firmRole) return { error: "This document has no firm signature to stamp." };
  const autoSign = Boolean(selected && firmRole);
  const signedAt = new Date();
  const signature = autoSign ? await store.readRepresentativeSignature() : null;
  if (autoSign && !signature) return { error: "Draw the firm signature in Assignments before this document can be signed automatically." };
  const stamp = autoSign && signature && firmRole && remote
    ? firmStampFields({ template: remote as FirmTemplate, firmRole, signaturePngBase64: signature.toString("base64"), signedAt })
    : null;
  if (autoSign && !stamp) return { error: "This document has no firm signature field to stamp." };
  const values = remote ? prefillValues(templateFieldNames(remote), {
    name: client.name,
    email: client.email,
    address: client.address,
    city: client.city,
    state: client.state,
    zip: client.zip,
    phone: client.phone,
    spouseName: client.spouseName,
    services: workflow ? letterServices(workflow.services, engagementHasTaxReturn(workflow.services) ? [workflow.filingTypeId || workflow.taxpayerType] : []).services.join(", ") : undefined,
  }) : {};
  const spouseEmail = client.intake?.spouseEmail.trim().toLowerCase() ?? "";
  if (template.kind === "poa_spouse" && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(spouseEmail) || spouseEmail === client.email.toLowerCase())) {
    return { error: "Add the spouse's own email on the data form before sending the spouse's Form 2848." };
  }
  const recipient = template.kind === "poa_spouse"
    ? { name: client.spouseName || client.name, email: spouseEmail }
    : { name: client.name, email: client.email };
  const { data: packet, error } = await db.from("signing_packets").insert({
    return_id: returnId,
    template_id: template.docuseal_template_id,
    template_ref: template.id,
    recipient: recipient.email,
    sent_at: new Date().toISOString(),
  }).select("id").single();
  if (error) throw error;
  try {
    const letterTitle = template.kind === "engagement"
      ? engagementLetterTitle({
          name: client.name,
          year: item.taxYear,
          type: taxpayerTypeLabel(item.taxpayerType).toLowerCase(),
          entity: item.entity,
        })
      : null;
    const signers = await signingApi("/submissions", {
      template_id: template.docuseal_template_id,
      send_email: true,
      ...(letterTitle ? { message: { subject: letterTitle } } : {}),
      submitters: [
        {
          role: clientRole,
          name: recipient.name,
          email: recipient.email,
          external_id: packet.id,
          ...(Object.keys(values).length ? { values } : {}),
        },
        ...(firmRole ? [{
          role: firmRole,
          name: assignments.signerName,
          email: assignments.signerEmail,
          ...(stamp ? { completed: true, send_email: false, fields: stamp.fields } : {}),
        }] : []),
      ],
    });
    const signer = (signers as CreatedSigner[])[0];
    const id = signer?.submission_id;
    if (typeof id !== "number" || !Number.isSafeInteger(id)) throw new Error("Unconfirmed submission.");
    const link = signLink(signer);
    const update = await db.from("signing_packets").update({
      submission_id: id,
      status: "pending",
      ...(link ? { sign_url: link } : {}),
    }).eq("id", packet.id).eq("status", "creating");
    if (update.error) throw update.error;
    if (stamp && signature) {
      const fingerprint = signatureFingerprint(signature);
      await db.from("signing_packets").update({
        firm_signed_at: stamp.signedAt,
        firm_signer_name: assignments.signerName,
        firm_signature_sha256: fingerprint,
      }).eq("id", packet.id);
      const documentName = bothPartyDocument(template.kind)?.name ?? "the document";
      try {
        await store.recordFirmSignature({
          signedAt: stamp.signedAt,
          signerName: assignments.signerName,
          signerEmail: assignments.signerEmail,
          documentName,
          templateRef: template.id,
          returnId,
          packetId: packet.id,
          submissionId: id,
          signatureSha256: fingerprint,
          dateLabel: stamp.dateLabel,
        }, signature);
        const people = await store.listProfiles();
        const author = people.find((person) => isActiveStaff(person) && person.staffRank === "owner") ?? people.find((person) => isActiveStaff(person));
        if (author) {
          await store.addMessage({
            profileId,
            returnId,
            authorId: author.id,
            authorRole: "staff",
            kind: "note",
            body: `${assignments.signerName}'s saved signature was applied to ${documentName} at ${stamp.signedAt}. The document date is ${stamp.dateLabel} America/Chicago. Signature fingerprint ${fingerprint}.`,
          });
        }
      } catch (error) {
        reportError("Firm signature record failed", error);
        // The document is already signed. A storage miss must not turn that into a failed send.
      }
    }
  } catch (error) {
    reportError("DocuSeal send failed", error);
    const result = await db.from("signing_packets").update({ status: "Verify in DocuSeal" }).eq("id", packet.id).eq("status", "creating");
    if (result.error) throw result.error;
    revalidateSigning(profileId, returnId, template.id);
    return { error: "DocuSeal could not email this document." };
  }
  revalidateSigning(profileId, returnId, template.id);
  return { error: null };
}

type TemplateRow = SendableTemplate & { name?: string | null };

export async function practiceTemplateSeeds(): Promise<{ kind: BothPartyKind; templateId: string }[]> {
  const db = packetDb();
  if (!db) return [];
  const templates = await db.from("signing_templates").select("id,docuseal_template_id,archived_at,kind");
  if (templates.error) return [];
  const rows = (templates.data ?? []) as { id: string; docuseal_template_id: string | null; archived_at: string | null; kind: string | null }[];
  return bothPartyDocuments.flatMap((document) => {
    const match = rows.find((row) => row.kind === document.kind && row.docuseal_template_id && !row.archived_at);
    return match ? [{ kind: document.kind, templateId: match.id }] : [];
  });
}

export async function listSendableSmartdocs(): Promise<{ id: string; name: string; kind: string | null }[]> {
  const db = packetDb();
  if (!db) return [];
  const templates = await db.from("signing_templates").select("id,name,docuseal_template_id,archived_at,kind");
  if (templates.error) return [];
  return ((templates.data ?? []) as { id: string; name: string | null; docuseal_template_id: string | null; archived_at: string | null; kind: string | null }[])
    .filter((row) => row.docuseal_template_id && !row.archived_at)
    .map((row) => ({ id: row.id, name: row.name?.trim() || "Document", kind: row.kind }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function sendableDocumentError(templateId: string): Promise<string | null> {
  const db = packetDb();
  if (!db) return "Configure DocuSeal before sending a document.";
  const found = await db.from("signing_templates").select("id,docuseal_template_id,archived_at").eq("id", templateId).maybeSingle();
  if (found.error) return "The document could not be checked.";
  const row = found.data as { docuseal_template_id: string | null; archived_at: string | null } | null;
  if (!row?.docuseal_template_id || row.archived_at) return "The document is no longer available.";
  return null;
}

export async function sendAutomationDocument(templateId: string, profileId: string, returnId: string): Promise<SendResult & { name: string; skipped?: boolean }> {
  const db = packetDb();
  if (!db) return { error: "Configure DocuSeal before sending.", name: "the document" };
  const templateResult = await db.from("signing_templates").select("id,name,docuseal_template_id,signer_role,archived_at,kind").eq("id", templateId).maybeSingle();
  if (templateResult.error) return { error: "The document could not be checked.", name: "the document" };
  const template = templateResult.data as TemplateRow | null;
  const name = template?.name?.trim() || "the document";
  if (!template?.docuseal_template_id || template.archived_at) return { error: "The document is no longer available.", name };
  const store = getStore();
  const [client, returns] = await Promise.all([store.getProfile(profileId), store.listReturns(profileId)]);
  const item = returns.find((row) => row.id === returnId);
  if (!item || client?.role !== "client") return { error: "Choose a client and a return.", name };
  if (!documentApplies(template.kind, { taxpayerType: item.taxpayerType, spouseName: client.spouseName, intake: client.intake })) return { error: null, name, skipped: true };
  const existing = await db.from("signing_packets").select("id").eq("return_id", returnId).eq("template_ref", templateId);
  if (existing.error) return { error: "The document could not be checked.", name };
  if ((existing.data ?? []).length > 0) return { error: null, name };
  const sent = await sendLoadedSmartdoc(template, profileId, returnId);
  return { ...sent, name };
}
