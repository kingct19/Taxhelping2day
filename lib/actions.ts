"use server";

import { clientMayCancel, isStage, nextEngagementStage, sendBackTarget, shownStage, stages } from "@/lib/return-workflow";
import { deriveStage, filingPlace, filingPrompt, filingStatusLabel } from "@/lib/next-action";
import { runDocumentsReady, runEfileSigned, runEnteredStage, runFilingAccepted, runInvited, runProfileComplete, runReturnCancelled, runTagChange } from "@/lib/automation-run";
import { currentFilingYear } from "@/lib/automations";
import { advanceBlocker, sendBackBlocker } from "@/lib/engagement";
import { seedOrganizer } from "@/lib/organizer";
import { requestRoot, requestThreads } from "@/lib/request-thread";
import { preparationBlockers, reviewBlockers } from "@/lib/return-readiness";
import type { DocumentOverrides } from "@/lib/season";
import { documentOverrideLimit, emptyServiceChoices, isServiceWorkState, mergeServiceWork, preparationChecklist, reviewChecklist, serviceWorkItems, type DeskIssue, type FederalDirection, type ServiceChoices, type ServiceWork } from "@/lib/return-desk";
import { randomUUID } from "crypto";
import { clerkClient } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { canImportClients, canView, isOwnerOrAdmin, lockedMessage } from "@/lib/access";
import { trustedOrigin } from "@/lib/env";
import { requireAccess, requireOwnerOrAdmin, requireProfile } from "@/lib/auth";
import { firm, siteUrl } from "@/lib/firm";
import { renderFirmEmail, sendFirmEmail } from "@/lib/integrations/resend";
import { emailClient, notifyAssignment, notifyClientActivity, notifyClientReply, notifyNoteMentions, notifyReviewer } from "@/lib/notifications";
import { reportError } from "@/lib/monitoring";
import { getStore } from "@/lib/store";
import { isActiveStaff, isStaffRank, isStaffStatus, teammateUpdateError } from "@/lib/teammates";
import { buildSignedPdf } from "@/lib/pdf";
import { buildEfileRecord, efileRecordName } from "@/lib/efile-pdf";
import { sendSpouseEfile, spouseSubmissionId } from "@/lib/efile-signing";
import { formatBytes } from "@/lib/inbox-view";
import { isImageType } from "@/lib/file-types";
import { readUpload, readUploads } from "@/lib/uploads";
import { parseFilingCatalog, returnTaxpayerType } from "@/lib/filing-catalog";
import { defaultServiceCards, isServiceCardId } from "@/lib/service-cards";
import { nextInvoiceStatus, parseDollars } from "@/lib/integrations/rules";
import { draftEngagementInvoice, invoicingConnected, syncInvoiceDraft, withdrawInvoice } from "@/lib/integrations/invoicing";
import { cancelBookkeepingSubscription, changeBookkeepingSubscription, startBookkeepingSubscription } from "@/lib/integrations/bookkeeping-subscriptions";
import { markEngagementFeeRefunded, refundEngagementFee, sendEngagementFee } from "@/lib/integrations/engagement-fee";
import { subscriptionAmount } from "@/lib/subscriptions";
import { syncClient, syncDocument, syncReturn, syncSignature } from "@/lib/integrations/sync";
import { returnDeliveryMessage } from "@/lib/return-delivery";
import { clientIntake, dataFormReady, intakeError, intakeFromForm, publicIntake } from "@/lib/client-intake";
import { prefillIntake } from "@/lib/data-wizard";
import { isBankMethod, requiredPoaParties, type PoaParty } from "@/lib/intake-forms";
import { isFilingNeed } from "@/lib/filing-needs";
import { clientImportRows, type ClientImportResult, type ClientImportRow } from "@/lib/client-import";
import { letterServices } from "@/lib/letter-services";
import { isBookkeepingTier, quoteApprovalBlock, quoteTotal } from "@/lib/fee-schedule";
import { invoiceForGate, isConversationChannel, isDocumentKind, isEfileSigner, isFilingJurisdiction, isFilingStatus, isInvoiceStatus, isLeadSource, isRejectionOwner, isRequestBlock, isTaskStatus, isBuiltInFilingType, isTaxpayerType, orderedFilingTypes, primaryFilingType, serviceLines, type ConversationChannel, type ConversationPatch, type EfileSigner, type FormResult, type Profile, type ProfileUpdate, type QuoteLine, type RequestState, type SignatureKind } from "@/lib/types";

function profilePatch(profile: Profile, extra: Partial<ProfileUpdate> = {}): ProfileUpdate {
  return {
    name: profile.name,
    phone: profile.phone,
    address: profile.address,
    city: profile.city,
    state: profile.state,
    zip: profile.zip,
    taxpayerType: profile.taxpayerType,
    filingTypes: profile.filingTypes,
    spouseName: profile.spouseName,
    taxYears: profile.taxYears,
    intake: profile.intake,
    ...extra,
  };
}

function sameName(left: string, right: string): boolean {
  return left.trim().toLowerCase().replace(/\s+/g, " ") === right.trim().toLowerCase().replace(/\s+/g, " ");
}

function isPng(bytes: Uint8Array) {
  return bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
}

async function requireActiveStaff(id: string) {
  if (!id) return;
  const person = await getStore().getProfile(id);
  if (!person || !isActiveStaff(person)) throw new Error("Choose a staff member.");
}

async function ensureAuthorizations(profileId: string, returnId: string, version: number, staffId: string) {
  const store = getStore();
  const [profile, existing] = await Promise.all([store.getProfile(profileId), store.listAuthorizations(returnId)]);
  const signers: EfileSigner[] = profile?.spouseName.trim() ? ["taxpayer", "spouse"] : ["taxpayer"];
  for (const signer of signers) {
    if (existing.some((item) => item.signer === signer && item.returnVersion === version)) continue;
    await store.saveAuthorization({ returnId, signer, returnVersion: version, method: null, status: "needed", signedAt: null, evidence: "" });
  }
  const spouse = existing.find((item) => item.signer === "spouse" && item.returnVersion === version);
  if (!signers.includes("spouse") || (spouse && (spouse.status === "signed" || spouseSubmissionId(spouse) !== null))) return;
  await emailSpouseEfile(profileId, returnId, staffId);
}

async function emailSpouseEfile(profileId: string, returnId: string, staffId: string) {
  let problem: string | null;
  try {
    problem = await sendSpouseEfile(profileId, returnId);
  } catch (error) {
    reportError("Spouse 8879 link failed", error);
    problem = "DocuSeal could not email the spouse's signing link. Try again, or record a paper signature.";
  }
  await getStore().addMessage({
    profileId, returnId, authorId: staffId, authorRole: "staff", kind: "note",
    body: problem ?? "Emailed the spouse their own Form 8879 signing link.",
  });
  return problem;
}

export async function sendSpouseEfileLink(profileId: string, returnId: string) {
  const staff = await requireProfile("staff");
  const item = await getStore().getReturn(returnId);
  if (!item || item.profileId !== profileId) throw new Error("Return not found.");
  await emailSpouseEfile(profileId, returnId, staff.id);
  revalidateReturn(profileId, returnId);
}

async function syncRequestStage(profileId: string, returnId: string) {
  const store = getStore();
  const [messages, item] = await Promise.all([store.listMessages(profileId), store.getReturn(returnId)]);
  if (!item || item.profileId !== profileId) return;
  const next = deriveStage(item, requestThreads(messages.filter((row) => row.returnId === returnId)));
  await store.updateWorkflow(returnId, { ...item, ...next });
}

function revalidatePortal() {
  revalidatePath("/portal");
  revalidatePath("/portal/documents");
  revalidatePath("/portal/signatures");
  revalidatePath("/portal/messages");
  revalidatePath("/portal/profile");
  revalidatePath("/portal/efile");
  revalidatePath("/portal/engagement");
  revalidatePath("/portal/poa");
}

function revalidateReturn(profileId: string, returnId: string) {
  revalidatePath(`/returns/${profileId}/${returnId}`);
  revalidatePath("/returns");
  revalidatePortal();
  revalidatePath("/dashboard");
  revalidatePath("/inbox");
  revalidatePath("/tasks");
  revalidatePath("/tasks/table");
}

async function sendClerkInvite(email: string, role: "client" | "staff") {
  const headerList = await headers();
  const host = headerList.get("host") ?? "localhost:3000";
  const protocol = headerList.get("x-forwarded-proto") ?? "http";
  const origin = trustedOrigin(`${protocol}://${host}`);
  const clerk = await clerkClient();
  await clerk.invitations.createInvitation({
    emailAddress: email,
    redirectUrl: `${origin}/sign-up`,
    publicMetadata: { role },
    ignoreExisting: true,
  });
}

async function deliverInvite(email: string, role: "client" | "staff"): Promise<FormResult> {
  try {
    await sendClerkInvite(email, role);
  } catch (error) {
    reportError("Invitation email failed", error);
    const who = role === "client" ? "The client was added" : "They were added";
    return { error: `${who}, but the invite email did not send. Try Resend invite, or they can sign in with an email code.` };
  }
  return { error: null, notice: `Invite sent to ${email}.` };
}

export type ProfileSaveState = { error: string | null };

export async function saveProfile(_state: ProfileSaveState, formData: FormData): Promise<ProfileSaveState> {
  const profile = await requireProfile("client");
  const store = getStore();
  const catalog = await store.getFilingCatalog();
  const filingTypes = orderedFilingTypes(formData.getAll("taxpayerType").map((value) => String(value)), catalog.types.map((type) => type.id));
  if (filingTypes.length === 0) {
    return { error: "Choose at least one filing type. A job and a business can both be selected." };
  }
  const taxpayerType = filingTypes.some(isBuiltInFilingType) ? primaryFilingType(filingTypes) : profile.taxpayerType;
  const kept = (key: string, current: string) => (formData.has(key) ? String(formData.get(key) ?? "").trim() : current);
  const name = kept("name", profile.name);
  const phone = kept("phone", profile.phone);
  const address = kept("address", profile.address);
  const city = kept("city", profile.city);
  const state = kept("state", profile.state).toUpperCase();
  const zip = kept("zip", profile.zip);
  const spouseName = kept("spouseName", profile.spouseName);
  const taxYears = kept("taxYears", profile.taxYears);
  const rawTaxId = formData.has("taxId") ? String(formData.get("taxId") ?? "").trim() : "";
  const taxDigits = rawTaxId.replace(/\D/g, "");
  if (!name) return { error: "Enter your legal name." };
  if (!address) return { error: "Enter your street address." };
  if (phone && phone.replace(/\D/g, "").length < 10) return { error: "Enter a 10-digit phone number, or leave it blank." };
  if (state && !/^[A-Z]{2}$/.test(state)) return { error: "Use the two-letter state abbreviation." };
  if (zip && !/^\d{5}(-\d{4})?$/.test(zip)) return { error: "Enter a 5-digit ZIP code." };
  if (rawTaxId && taxDigits.length !== 9) {
    return { error: "Enter the 9-digit taxpayer ID, or leave it blank to keep the number on file." };
  }
  try {
    await store.updateProfile(profile.id, {
      name,
      phone,
      address,
      city,
      state,
      zip,
      taxpayerType,
      filingTypes,
      spouseName,
      taxYears,
      taxId: taxDigits || undefined,
    });
    await store.addMessage({
      profileId: profile.id,
      authorId: profile.id,
      authorRole: "client",
      body: "Profile saved.",
      kind: "event",
    });
    await openFilingTypes(profile.id, filingTypes, name);
    await syncClient(profile.id);
  } catch (error) {
    reportError("Profile save failed", error);
    return { error: "We could not save your profile. Check the fields and try again." };
  }
  revalidatePortal();
  revalidatePath("/inbox");
  redirect("/portal");
}

export type DataFormSaveState = { error: string | null };

export async function saveReturnData(_state: DataFormSaveState, formData: FormData): Promise<DataFormSaveState> {
  const profile = await requireProfile("client");
  const returnId = String(formData.get("returnId") ?? "");
  const store = getStore();
  const item = await store.getReturn(returnId).then((row) => (row && row.profileId === profile.id && !row.archivedAt ? row : null));
  if (!item) return { error: "Return not found." };
  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim();
  const city = String(formData.get("city") ?? "").trim();
  const state = String(formData.get("state") ?? "").trim().toUpperCase();
  const zip = String(formData.get("zip") ?? "").trim();
  const spouseName = formData.has("spouseName") ? String(formData.get("spouseName") ?? "").trim() : profile.spouseName;
  const rawTaxId = String(formData.get("taxId") ?? "").trim();
  const taxDigits = rawTaxId.replace(/\D/g, "");
  if (!name) return { error: "Enter your legal name." };
  if (!address) return { error: "Enter your street address." };
  if (phone.replace(/\D/g, "").length < 10) return { error: "Enter a 10-digit phone number." };
  if (state && !/^[A-Z]{2}$/.test(state)) return { error: "Use the two-letter state abbreviation." };
  if (zip && !/^\d{5}(-\d{4})?$/.test(zip)) return { error: "Enter a 5-digit ZIP code." };
  if (rawTaxId && taxDigits.length !== 9) {
    return { error: "Enter the 9-digit taxpayer ID, or leave it blank to keep the number on file." };
  }
  const formed = intakeFromForm(formData, prefillIntake(profile, item.desk));
  const problem = intakeError(formed.intake, item.taxpayerType);
  if (problem) return { error: problem };
  if (item.taxpayerType !== "business" && item.taxpayerType !== "nonprofit") {
    if (!formed.intake.dob) return { error: "Enter your date of birth." };
    if (!formed.intake.filingStatus) return { error: "Choose a filing status." };
    if (formed.intake.filingStatus === "mfj" && !spouseName) return { error: "Enter the spouse's name for a joint return." };
  }
  if (item.taxpayerType === "business") {
    if (!formed.intake.legalName.trim() || !formed.intake.entityType) return { error: "Enter the business name and entity type." };
  }
  if (formed.intake.returningClient) {
    if (!formed.intake.addressCurrent || !formed.intake.licenseMatchesSsn || !formed.intake.dependentChanges || !formed.intake.received1095a) {
      return { error: "Answer each question about what changed." };
    }
    if (!formed.intake.returningConfirmed) return { error: "Confirm the answers about what changed before saving." };
  }
  const ready = dataFormReady({
    name,
    email: profile.email,
    phone,
    address,
    spouseName,
    taxpayerType: item.taxpayerType,
    filingTypes: [item.taxpayerType],
    intake: formed.intake,
  });
  if (!ready) return { error: "Finish the required answers for this return." };
  const desk = { ...item.desk, dataForm: publicIntake(formed.intake), dataFormSavedAt: new Date().toISOString(), intakeAnswered: true };
  try {
    await store.updateProfile(profile.id, {
      name,
      phone,
      address,
      city,
      state,
      zip,
      taxpayerType: profile.taxpayerType,
      filingTypes: profile.filingTypes,
      spouseName,
      taxYears: profile.taxYears,
      taxId: taxDigits || undefined,
      intake: formed.intake,
      intakeSecretInput: formed.secretInput,
    });
    const saved = await store.updateWorkflow(returnId, { ...item, desk });
    if (!saved) return { error: "We could not save this data form. Try again." };
    await store.addMessage({
      profileId: profile.id,
      authorId: profile.id,
      authorRole: "client",
      returnId,
      body: `Data form saved for the ${item.taxYear} return.`,
      kind: "event",
    });
  } catch (error) {
    reportError("Return data form save failed", error);
    return { error: "We could not save this data form. Check the fields and try again." };
  }
  await draftEngagementInvoice(returnId);
  await runProfileComplete(profile.id);
  revalidatePortal();
  revalidatePath(`/portal/data/${returnId}`);
  revalidatePath(`/returns/${profile.id}/${returnId}`);
  redirect(`/portal/documents?return=${returnId}`);
}

export async function saveClientData(_state: DataFormSaveState, formData: FormData): Promise<DataFormSaveState> {
  const profile = await requireProfile("client");
  const store = getStore();
  const catalog = await store.getFilingCatalog();
  const types = profile.filingTypes?.length ? profile.filingTypes : [profile.taxpayerType];
  const chosen = catalog.types.filter((type) => types.includes(type.id));
  const individual = chosen.some((type) => type.id === "individual" || type.form.replace(/\D/g, "").startsWith("1040")) || profile.taxpayerType === "individual";
  const business = chosen.some((type) => type.id === "business" || /1120|1065/.test(type.form)) || profile.taxpayerType === "business";
  const nonprofit = chosen.some((type) => type.id === "nonprofit" || type.form.includes("990")) || profile.taxpayerType === "nonprofit";
  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim();
  const city = String(formData.get("city") ?? "").trim();
  const state = String(formData.get("state") ?? "").trim().toUpperCase();
  const zip = String(formData.get("zip") ?? "").trim();
  const spouseName = formData.has("spouseName") ? String(formData.get("spouseName") ?? "").trim() : profile.spouseName;
  const rawTaxId = String(formData.get("taxId") ?? "").trim();
  const taxDigits = rawTaxId.replace(/\D/g, "");
  if (!name) return { error: "Enter your legal name." };
  if (!address) return { error: "Enter your street address." };
  if (phone.replace(/\D/g, "").length < 10) return { error: "Enter a 10-digit phone number." };
  if (state && !/^[A-Z]{2}$/.test(state)) return { error: "Use the two-letter state abbreviation." };
  if (zip && !/^\d{5}(-\d{4})?$/.test(zip)) return { error: "Enter a 5-digit ZIP code." };
  if (rawTaxId && taxDigits.length !== 9) {
    return { error: "Enter the 9-digit taxpayer ID, or leave it blank to keep the number on file." };
  }
  const formed = intakeFromForm(formData, clientIntake(profile));
  const problem = intakeError(formed.intake, individual ? "individual" : profile.taxpayerType);
  if (problem) return { error: problem };
  if (individual && !nonprofit) {
    if (!formed.intake.dob) return { error: "Enter your date of birth." };
    if (!formed.intake.filingStatus) return { error: "Choose a filing status." };
    if (formed.intake.filingStatus === "mfj" && !spouseName) return { error: "Enter the spouse's name for a joint return." };
  }
  if (business) {
    if (!formed.intake.legalName.trim() || !formed.intake.entityType) return { error: "Enter the business name and entity type." };
  }
  const ready = dataFormReady({
    name,
    email: profile.email,
    phone,
    address,
    spouseName,
    taxpayerType: individual ? "individual" : profile.taxpayerType,
    filingTypes: [individual ? "individual" : "", business ? "business" : "", nonprofit ? "nonprofit" : ""].filter(Boolean),
    intake: formData.has("addressCurrent") ? formed.intake : { ...formed.intake, returningClient: false },
  });
  if (!ready) return { error: "Finish the required answers on your data form." };
  try {
    await store.updateProfile(profile.id, {
      name,
      phone,
      address,
      city,
      state,
      zip,
      taxpayerType: profile.taxpayerType,
      filingTypes: profile.filingTypes,
      spouseName,
      taxYears: profile.taxYears,
      taxId: taxDigits || undefined,
      intake: formed.intake,
      intakeSecretInput: formed.secretInput,
    });
    await store.addMessage({
      profileId: profile.id,
      authorId: profile.id,
      authorRole: "client",
      body: "Data form updated.",
      kind: "event",
    });
    const unanswered = (await store.listTeamReturns(profile.id)).filter((row) =>
      row.profileId === profile.id && !row.archivedAt && !row.desk.intakeAnswered && types.includes(row.filingTypeId || row.taxpayerType));
    for (const row of unanswered) {
      await store.updateWorkflow(row.id, { ...row, desk: { ...row.desk, intakeAnswered: true } });
    }
  } catch (error) {
    reportError("Client data form save failed", error);
    return { error: "We could not save this data form. Check the fields and try again." };
  }
  await runProfileComplete(profile.id);
  revalidatePortal();
  revalidatePath("/portal/profile");
  redirect("/portal/profile");
}

function revalidateAvatar(role: Profile["role"]) {
  if (role === "client") {
    revalidatePath("/portal", "layout");
    revalidatePath("/portal/profile");
    return;
  }
  revalidatePath("/settings", "layout");
  revalidatePath("/returns", "layout");
  revalidatePath("/inbox", "layout");
  revalidatePath("/dashboard", "layout");
}

export async function saveAvatar(formData: FormData): Promise<{ error: string | null }> {
  const profile = await requireProfile();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a photo." };
  const store = getStore();
  try {
    await store.saveAvatar({
      profileId: profile.id,
      contentType: file.type || "application/octet-stream",
      bytes: Buffer.from(await file.arrayBuffer()),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save the photo.";
    return { error: message };
  }
  revalidateAvatar(profile.role);
  return { error: null };
}

export async function saveRepresentativeSignature(formData: FormData): Promise<{ error: string | null; saved: boolean }> {
  const staff = await requireProfile("staff");
  if (!isOwnerOrAdmin(staff)) return { error: "Only an owner or admin can save the representative signature.", saved: false };
  const signature = String(formData.get("signature") ?? "");
  const match = signature.match(/^data:image\/png;base64,(.+)$/);
  if (!match) return { error: "Draw the signature first.", saved: false };
  try {
    await getStore().saveRepresentativeSignature(Buffer.from(match[1], "base64"));
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not save the signature.", saved: false };
  }
  revalidatePath("/settings/profile");
  revalidatePath("/settings/assignments");
  return { error: null, saved: true };
}

export async function removeAvatar(): Promise<{ error: string | null }> {
  const profile = await requireProfile();
  try {
    await getStore().clearAvatar(profile.id);
  } catch (error) {
    reportError("Photo removal failed", error);
    return { error: "Could not remove the photo." };
  }
  revalidateAvatar(profile.role);
  return { error: null };
}

export async function uploadDocument(formData: FormData) {
  const profile = await requireProfile("client");
  const kind = String(formData.get("kind") ?? "");
  const title = String(formData.get("title") ?? "").trim().slice(0, 240);
  if (!isDocumentKind(kind)) throw new Error("Choose what kind of document this is.");
  const files = await readUploads(formData, "file", profile.id);
  if (files.length === 0) throw new Error("Choose a file up to 15 MB.");
  const store = getStore();
  const requestedId = String(formData.get("returnId") ?? "");
  const found = requestedId ? await store.getReturn(requestedId) : null;
  const current = found && found.profileId === profile.id && !found.archivedAt ? found : null;
  for (const file of files) {
    const document = await store.addDocument({
      profileId: profile.id,
      returnId: current?.id ?? null,
      kind,
      filename: file.name,
      contentType: file.contentType,
      bytes: file.bytes,
    });
    await syncDocument(document.id);
    if (current) {
      const root = await store.addMessage({
        profileId: profile.id,
        returnId: current.id,
        requestState: "open",
        requestBlock: "filing",
        authorId: profile.id,
        authorRole: "client",
        kind: "message",
        body: (files.length > 1 ? "" : title) || file.name,
      });
      await store.addMessage({
        profileId: profile.id,
        previousId: root.id,
        returnId: current.id,
        documentId: document.id,
        requestState: "responded",
        requestBlock: "filing",
        authorId: profile.id,
        authorRole: "client",
        kind: "event",
        body: `Uploaded ${file.name} for review.`,
      });
    } else {
      await store.addMessage({
        profileId: profile.id,
        authorId: profile.id,
        authorRole: "client",
        documentId: document.id,
        body: `Uploaded ${file.name} for review.`,
        kind: "event",
      });
    }
  }
  await notifyClientActivity({ clientId: profile.id, returnId: current?.id ?? null, activity: "uploaded" });
  if (current) {
    await syncRequestStage(profile.id, current.id);
    revalidateReturn(profile.id, current.id);
  } else {
    revalidatePortal();
    revalidatePath("/inbox");
  }
}

function signableKind(value: string): SignatureKind | null {
  switch (value) {
    case "poa":
    case "poa_spouse":
    case "poa_business":
    case "bank":
      return value;
    default:
      return null;
  }
}

function signatureEvent(kind: SignatureKind): string {
  switch (kind) {
    case "poa":
      return "Signed Form 2848 for the taxpayer.";
    case "poa_spouse":
      return "Signed Form 2848 for the spouse.";
    case "poa_business":
      return "Signed Form 2848 for the LLC.";
    case "bank":
      return "Signed the credit and bank authorization.";
    case "engagement":
      return "Signed the engagement letter.";
    default: {
      const exhaustive: never = kind;
      return exhaustive;
    }
  }
}

export async function signDocument(formData: FormData) {
  const profile = await requireProfile("client");
  const kind = signableKind(String(formData.get("kind") ?? ""));
  const signature = String(formData.get("signature") ?? "");
  if (!kind) throw new Error("This form is not available to sign here.");
  const match = signature.match(/^data:image\/png;base64,(.+)$/);
  if (!match) throw new Error("Draw your signature in the box before signing.");
  const store = getStore();
  const fresh = await store.getProfile(profile.id);
  if (!fresh?.name) throw new Error("Add your legal name in your profile before signing.");
  const existing = await store.listSignatures(profile.id);
  if (existing.some((item) => item.kind === kind)) {
    if (kind !== "engagement") redirect("/portal/signatures");
    const open = (await store.listTeamReturns(profile.id)).filter((item) => item.profileId === profile.id && !item.archivedAt);
    const uncovered = open.some((item) => {
      const services = item.services.length > 0 ? item.services : ["tax_return" as const];
      const covered = item.desk.letterServices ?? ["tax_return" as const];
      return services.some((service) => !covered.includes(service));
    });
    if (!uncovered) redirect("/portal/signatures");
  }
  const taxId = await store.getTaxId(profile.id);
  const spouseTaxId = String(formData.get("spouseTaxId") ?? "").replace(/\D/g, "");
  const poaParty: PoaParty | null = kind === "poa" ? "taxpayer" : kind === "poa_spouse" ? "spouse" : kind === "poa_business" ? "business" : null;
  if (poaParty && !requiredPoaParties(fresh).some((party) => party === poaParty)) throw new Error("This Form 2848 is not needed for your return.");
  if (poaParty && (!fresh.address || !fresh.taxYears?.trim())) throw new Error("Add your address and the tax years in your profile before signing.");
  if ((poaParty === "taxpayer" || poaParty === "business") && !taxId) throw new Error("Add your taxpayer ID in your profile before signing.");
  if (poaParty === "spouse" && !fresh.spouseName.trim()) throw new Error("Add your spouse's name in your profile before signing.");
  if (poaParty === "spouse" && spouseTaxId.length !== 9) throw new Error("Enter your spouse's 9-digit Social Security number.");
  const method = String(formData.get("method") ?? "");
  const bankName = String(formData.get("bankName") ?? "").trim().slice(0, 80);
  const routing = String(formData.get("routing") ?? "").replace(/\D/g, "");
  const account = String(formData.get("account") ?? "").replace(/\D/g, "");
  const accountType = String(formData.get("accountType") ?? "") === "savings" ? "savings" : "checking";
  const bank = kind === "bank" && isBankMethod(method)
    ? { method, bankName, routing, account, accountType: accountType as "checking" | "savings" }
    : undefined;
  if (kind === "bank" && !bank) throw new Error("Choose how the return should handle the money.");
  if (bank && bank.method !== "paper_check" && (!bank.bankName || routing.length !== 9 || account.length < 4 || account.length > 17)) {
    throw new Error("Enter the bank name, the 9-digit routing number, and an account number of 4 to 17 digits.");
  }
  const feeAmount = String(formData.get("feeAmount") ?? "").trim().slice(0, 20);
  const feeService = String(formData.get("feeService") ?? "").trim().slice(0, 80);
  const feeInterval = (["once", "weekly", "monthly", "quarterly"] as const).find((item) => item === String(formData.get("feeInterval") ?? "")) ?? "";
  const intake = clientIntake(fresh);
  if (kind === "bank" && (feeAmount || feeService || feeInterval)) {
    await store.updateProfile(fresh.id, profilePatch(fresh, {
      intake: { ...intake, feeAmount, feeService, feeInterval },
    }));
  }
  const openReturns = (await store.listTeamReturns(fresh.id)).filter((item) => item.profileId === fresh.id && !item.archivedAt);
  const lines = [...new Set(openReturns.flatMap((item) => item.services))];
  const taxFiles = openReturns.filter((item) => item.services.length === 0 || item.services.includes("tax_return"));
  const selected = letterServices(lines, taxFiles.map((item) => item.filingTypeId || item.taxpayerType));
  const representativeSignature = kind === "poa" || kind === "poa_spouse" || kind === "poa_business" ? await store.readRepresentativeSignature() : null;
  const headerList = await headers();
  const signedAt = new Date();
  const bytes = await buildSignedPdf({
    kind,
    profile: fresh,
    taxId,
    spouseTaxId: spouseTaxId || null,
    poaParty: poaParty ?? undefined,
    bank,
    services: selected.services,
    retainerRequired: selected.retainer,
    auditIncluded: selected.auditIncluded,
    businessName: intake.legalName,
    fee: kind === "bank" ? { amount: feeAmount, service: feeService, interval: feeInterval || "as billed", cardLast4: intake.cardLast4 } : undefined,
    representativeSignature,
    signaturePng: Buffer.from(match[1], "base64"),
    signedAt,
    ip: headerList.get("x-forwarded-for") ?? "local",
    userAgent: headerList.get("user-agent") ?? "unknown",
  });
  const signed = await store.addSignature({
    profileId: profile.id,
    kind,
    ip: headerList.get("x-forwarded-for") ?? "local",
    userAgent: headerList.get("user-agent") ?? "unknown",
    bytes: Buffer.from(bytes),
  });
  await syncSignature(signed.id);
  if (kind === "engagement") await coverEngagementLetter(profile.id);
  await store.addMessage({
    profileId: profile.id,
    authorId: profile.id,
    authorRole: "client",
    body: signatureEvent(kind),
    kind: "event",
  });
  await notifyClientActivity({ clientId: profile.id, returnId: null, activity: "signed", what: signatureEvent(kind).replace(/^Signed /, "").replace(/\.$/, "") });
  revalidatePortal();
  revalidatePath("/inbox");
  redirect("/portal");
}

async function inviteOne(staff: Profile, email: string, name: string): Promise<{ client: Profile; delivered: FormResult }> {
  const store = getStore();
  const client = await store.createClient({ email, name });
  await syncClient(client.id);
  await sendEngagementFee(client.id);
  await runInvited(client.id);
  await store.addMessage({
    profileId: client.id,
    authorId: staff.id,
    authorRole: "staff",
    body: "Invited to the portal.",
    kind: "event",
  });
  const delivered = await deliverInvite(email, "client");
  return { client, delivered };
}

function revalidateInvites() {
  revalidatePath("/contacts");
  revalidatePath("/inbox");
  revalidatePath("/settings/teammates");
}

export async function inviteClient(formData: FormData): Promise<FormResult> {
  const staff = await requireProfile("staff");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const name = String(formData.get("name") ?? "").trim();
  if (!email.includes("@")) {
    return { error: "Enter an email address." };
  }
  const { delivered } = await inviteOne(staff, email, name);
  revalidateInvites();
  return delivered;
}

const inviteBatchSize = 5;
const inviteBatchPauseMs = 1000;
const importing = new Set<string>();

async function openImportedServices(client: Profile, row: ClientImportRow) {
  const store = getStore();
  const taxpayerType = row.taxpayerType ?? client.taxpayerType;
  const taxYear = currentFilingYear();
  await store.createReturn({ profileId: client.id, taxYear, entity: row.name, taxpayerType, filingTypeId: taxpayerType, source: "inquiry", services: row.services });
  const opened = (await store.listTeamReturns(client.id)).find((item) => item.profileId === client.id && item.taxYear === taxYear && item.entity.toLowerCase() === row.name.toLowerCase() && (item.filingTypeId || item.taxpayerType) === taxpayerType);
  if (!opened) return;
  const choices = emptyServiceChoices();
  await store.updateWorkflow(opened.id, {
    ...opened,
    services: row.services,
    desk: { ...opened.desk, serviceChoices: choices, serviceSavedAt: new Date().toISOString(), serviceWork: mergeServiceWork(row.services, choices, opened.desk.serviceWork), intakeAnswered: row.services.includes("tax_return") ? opened.desk.intakeAnswered : true },
  });
  await draftEngagementInvoice(opened.id);
  await syncReturn(opened.id);
}

async function importClient(staff: Profile, row: ClientImportRow): Promise<ClientImportResult> {
  const result = { email: row.email, name: row.name };
  try {
    const { client, delivered } = await inviteOne(staff, row.email, row.name);
    if (row.taxpayerType && row.taxpayerType !== client.taxpayerType) {
      await getStore().updateProfile(client.id, profilePatch(client, { taxpayerType: row.taxpayerType, filingTypes: [row.taxpayerType] }));
    }
    if (row.services.length) await openImportedServices(client, row);
    return delivered.error ? { ...result, status: "error", message: delivered.error } : { ...result, status: "invited", message: "Invite sent." };
  } catch (error) {
    reportError("Client import failed", error);
    return { ...result, status: "error", message: "This client could not be added. Try inviting them on their own." };
  }
}

export async function bulkInviteClients(input: ClientImportRow[]): Promise<{ error: string | null; results: ClientImportResult[] }> {
  const staff = await requireProfile("staff");
  if (!canImportClients(staff)) return { error: lockedMessage("intake"), results: [] };
  const parsed = clientImportRows.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the file and try again.", results: [] };
  const known = new Map((await getStore().listProfiles()).map((person) => [person.email.toLowerCase(), person]));
  const results: ClientImportResult[] = [];
  const pending: ClientImportRow[] = [];
  const claimed = new Set<string>();
  for (const row of parsed.data) {
    const person = known.get(row.email);
    if (person || claimed.has(row.email) || importing.has(row.email)) {
      const message = person ? (person.role === "staff" ? "Already a teammate." : "Already a client.") : claimed.has(row.email) ? "Listed more than once." : "Already being imported.";
      results.push({ email: row.email, name: row.name, status: "skipped", message });
      continue;
    }
    claimed.add(row.email);
    importing.add(row.email);
    pending.push(row);
  }
  try {
    for (let start = 0; start < pending.length; start += inviteBatchSize) {
      if (start > 0) await new Promise((resolve) => setTimeout(resolve, inviteBatchPauseMs));
      results.push(...(await Promise.all(pending.slice(start, start + inviteBatchSize).map((row) => importClient(staff, row)))));
    }
  } finally {
    for (const row of pending) importing.delete(row.email);
  }
  revalidateInvites();
  revalidatePath("/returns");
  return { error: null, results };
}

export async function resendInvite(profileId: string): Promise<FormResult> {
  const actor = await requireProfile("staff");
  const person = await getStore().getProfile(profileId);
  if (!person?.email) return { error: "That person has no email on file." };
  if (person.role === "staff" && actor.staffRank !== "owner") return { error: "Only an owner can invite teammates." };
  if (person.role === "client" && person.portalAcceptedAt) return { error: "This client has already joined the portal." };
  const delivered = await deliverInvite(person.email, person.role);
  if (!delivered.error && person.role === "client") {
    await getStore().addMessage({ profileId, authorId: actor.id, authorRole: "staff", body: "Invite sent again.", kind: "event" });
    revalidatePath("/inbox");
  }
  return delivered;
}

export async function setContactArchived(profileId: string, archived: boolean): Promise<FormResult> {
  const actor = await requireOwnerOrAdmin();
  const store = getStore();
  const person = await store.getProfile(profileId);
  if (!person || person.role !== "client") return { error: "That client is not on this desk." };
  if (archived) {
    const open = (await store.listTeamReturns(profileId)).some((row) => row.profileId === profileId && shownStage(row) !== "canceled" && row.stage !== "renewal");
    if (open) return { error: "Close this client's open files before archiving them." };
  }
  await store.setProfileArchived(profileId, archived);
  await store.addMessage({ profileId, authorId: actor.id, authorRole: "staff", kind: "event", body: archived ? "Archived this client." : "Restored this client." });
  revalidatePath("/contacts");
  revalidatePath(`/contacts/${profileId}`);
  revalidatePath("/inbox");
  revalidatePath("/dashboard");
  return { error: null };
}

export async function deleteClientDocument(profileId: string, documentId: string): Promise<FormResult> {
  const actor = await requireAccess("documents");
  const store = getStore();
  const document = (await store.listDocuments(profileId)).find((item) => item.id === documentId);
  if (!document) return { error: "That file is already gone." };
  await store.deleteDocument(documentId);
  await store.addMessage({ profileId, returnId: document.returnId ?? undefined, authorId: actor.id, authorRole: "staff", kind: "event", body: `Deleted ${document.filename}.` });
  if (document.returnId) revalidateReturn(profileId, document.returnId);
  revalidatePath(`/contacts/${profileId}`);
  revalidatePortal();
  return { error: null };
}

export async function inviteTeammate(formData: FormData): Promise<FormResult> {
  const actor = await requireProfile("staff");
  if (actor.staffRank !== "owner") return { error: "Only an owner can change teammates." };
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const name = String(formData.get("name") ?? "").trim();
  const rankValue = String(formData.get("staffRank") ?? "staff");
  if (!email.includes("@")) {
    return { error: "Enter an email address." };
  }
  if (!isStaffRank(rankValue)) {
    return { error: "Choose a role." };
  }
  const store = getStore();
  const teammate = await store.createStaff({ email, name, staffRank: rankValue });
  if (!teammate) {
    return { error: "That email already belongs to a client." };
  }
  const delivered = await deliverInvite(email, "staff");
  revalidatePath("/settings/teammates");
  return delivered;
}

export async function updateTeammate(formData: FormData) {
  const actor = await requireProfile("staff");
  const store = getStore();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const nextRank = String(formData.get("staffRank") ?? "");
  const nextStatus = String(formData.get("staffStatus") ?? "");
  if (!isStaffRank(nextRank) || !isStaffStatus(nextStatus)) {
    return { error: "Choose a role and a status." };
  }
  const profiles = await store.listProfiles();
  const activeOwnerIds = profiles.filter((person) => person.role === "staff" && person.staffRank === "owner" && person.staffStatus === "active").map((person) => person.id);
  const error = teammateUpdateError({
    actorId: actor.id,
    actorRank: actor.staffRank,
    targetId: id,
    nextRank,
    nextStatus,
    activeOwnerIds,
  });
  if (error) return { error };
  const saved = await store.updateTeammate(id, { name, staffRank: nextRank, staffStatus: nextStatus });
  if (!saved) return { error: "That teammate is not on this desk." };
  revalidatePath("/settings/teammates");
  revalidatePath("/settings/profile");
  revalidatePath("/inbox");
  revalidatePath("/returns");
  revalidatePath("/tasks/table");
  return { error: null };
}

export async function saveStaffName(_state: { error: string | null }, formData: FormData): Promise<{ error: string | null }> {
  const actor = await requireProfile("staff");
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  if (!name) return { error: "Enter your name." };
  if (name.length > 120) return { error: "Use a shorter name." };
  const saved = await getStore().updateTeammate(actor.id, {
    name,
    staffRank: actor.staffRank,
    staffStatus: actor.staffStatus,
  });
  if (!saved) return { error: "Your name could not be saved." };
  revalidatePath("/settings/profile");
  revalidatePath("/returns", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/inbox");
  revalidatePath("/tasks/table");
  return { error: null };
}

function formError(error: unknown): FormResult {
  unstable_rethrow(error);
  if (error instanceof Error && error.constructor === Error) return { error: error.message };
  reportError("Client form failed", error);
  return { error: "That did not save. Try again, or message the firm." };
}

async function asForm(work: () => Promise<unknown>): Promise<FormResult> {
  try {
    await work();
    return { error: null };
  } catch (error) {
    return formError(error);
  }
}

export async function uploadDocumentForm(formData: FormData): Promise<FormResult> {
  return asForm(() => uploadDocument(formData));
}

export async function signDocumentForm(formData: FormData): Promise<FormResult> {
  return asForm(() => signDocument(formData));
}

export async function respondToRequest(profileId: string, previousId: string, form: FormData): Promise<FormResult> {
  return asForm(() => advanceRequest(profileId, previousId, form));
}

export async function saveServiceEngagementForm(data: FormData): Promise<FormResult> {
  return asForm(() => saveServiceEngagement(data));
}

function hourKey(): string {
  return new Date().toISOString().slice(0, 13);
}

export async function postMessage(formData: FormData) {
  const profile = await requireProfile();
  const body = String(formData.get("body") ?? "").trim();
  const clientId = String(formData.get("clientId") ?? profile.id);
  const targetId = profile.role === "staff" ? clientId : profile.id;
  const requested = String(formData.get("kind") ?? "message");
  const kind = profile.role === "staff" && requested === "note" ? "note" : "message";
  const store = getStore();
  const attachments = [];
  if (profile.role === "client" && kind === "message") {
    const files = await readUploads(formData, "files", profile.id);
    for (const file of files) {
      const document = await store.addDocument({
        profileId: profile.id,
        kind: "other",
        filename: file.name,
        contentType: file.contentType,
        bytes: file.bytes,
      });
      await syncDocument(document.id);
      attachments.push({
        id: document.id,
        name: document.filename,
        size: formatBytes(file.size),
        type: isImageType(file.contentType) ? "image" as const : "file" as const,
        documentId: document.id,
        url: `/files/documents/${document.id}`,
      });
    }
  }
  if (!body && attachments.length === 0) return;
  await store.addMessage({
    profileId: targetId,
    authorId: profile.id,
    authorRole: profile.role,
    body: body || "Attachment",
    kind,
    delivery: kind === "message" ? "sent" : null,
    attachments,
  });
  if (profile.role === "client" && kind === "message") {
    await notifyClientReply({ clientId: targetId, clientName: profile.name || profile.email, body: body || "Attachment" });
  }
  if (profile.role === "staff" && kind === "message") await emailClient({ profileId: targetId, template: "message", key: hourKey() });
  if (kind === "note") {
    await notifyNoteMentions({ authorId: profile.id, clientId: targetId, body, href: `${siteUrl}/inbox?id=${targetId}` });
  }
  revalidatePath("/inbox");
  revalidatePortal();
}

export async function markPortalMessagesSeen(): Promise<{ updated: number }> {
  const profile = await requireProfile("client");
  const updated = await getStore().markStaffMessagesSeen(profile.id);
  if (updated > 0) revalidatePortal();
  return { updated };
}

export async function updateConversation(id: string, patch: ConversationPatch) {
  await requireProfile("staff");
  if (!id) return;
  const store = getStore();
  const next = patch.tags
    ? { ...patch, tags: patch.tags.map((tag) => tag.trim()).filter(Boolean) }
    : patch;
  if (next.tags) {
    for (const name of next.tags) await store.ensureTag(name);
  }
  if (next.assigneeId) await requireActiveStaff(next.assigneeId);
  await store.updateConversation(id, next);
  revalidatePath("/inbox");
}

export async function markConversationRead(id: string) {
  await requireProfile("staff");
  if (!id) return;
  await getStore().markConversationRead(id);
  revalidatePath("/inbox");
}

export async function createInboxConversation(input: { profileId: string; subject: string; channel: string; body: string }) {
  const staff = await requireProfile("staff");
  const channel: ConversationChannel = isConversationChannel(input.channel) ? input.channel : "chat";
  const store = getStore();
  const client = await store.getProfile(input.profileId);
  if (!client || client.role !== "client") return null;
  const conversation = await store.createConversation({
    profileId: client.id,
    subject: input.subject.trim() || client.name || client.email,
    channel,
    assigneeId: staff.id,
    createdByMe: true,
  });
  const body = input.body.trim();
  if (body) {
    await store.addMessage({
      profileId: client.id,
      conversationId: conversation.id,
      authorId: staff.id,
      authorRole: "staff",
      body,
      kind: "message",
      delivery: "sent",
    });
    await emailClient({ profileId: client.id, template: "message", key: hourKey() });
  }
  revalidatePath("/inbox");
  return client.id;
}

export async function sendConversationMessage(formData: FormData) {
  const staff = await requireProfile("staff");
  const conversationId = String(formData.get("conversationId") ?? "");
  const body = String(formData.get("body") ?? "").trim();
  const kind = String(formData.get("kind") ?? "message") === "note" ? "note" : "message";
  const store = getStore();
  const conversation = await store.getConversation(conversationId);
  if (!conversation) return;
  const files = await readUploads(formData, "files", staff.id);
  const attachments = [];
  for (const file of files) {
    const document = await store.addDocument({
      profileId: conversation.profileId,
      kind: "other",
      filename: file.name,
      contentType: file.contentType,
      bytes: file.bytes,
    });
    await syncDocument(document.id);
    attachments.push({
      id: document.id,
      name: document.filename,
      size: formatBytes(file.size),
      type: isImageType(file.contentType) ? "image" as const : "file" as const,
      documentId: document.id,
      url: `/files/documents/${document.id}`,
    });
  }
  if (!body && attachments.length === 0) return;
  await store.addMessage({
    profileId: conversation.profileId,
    conversationId: conversation.id,
    authorId: staff.id,
    authorRole: "staff",
    body: body || "Attachment",
    kind,
    delivery: kind === "message" ? "sent" : null,
    attachments,
  });
  if (kind === "note" && body) {
    await notifyNoteMentions({ authorId: staff.id, clientId: conversation.profileId, body, href: `${siteUrl}/inbox?id=${conversation.profileId}` });
  }
  if (kind === "message") await emailClient({ profileId: conversation.profileId, template: "message", key: hourKey() });
  revalidatePath("/inbox");
  revalidatePath(`/contacts/${conversation.profileId}`);
}

export async function setFileFlags(formData: FormData) {
  await requireProfile("staff");
  const clientId = String(formData.get("clientId") ?? "");
  const flag = String(formData.get("flag") ?? "");
  const store = getStore();
  const profile = await store.getProfile(clientId);
  if (!profile || profile.role !== "client") {
    return;
  }
  if (flag === "star") {
    await store.setFileFlags(clientId, { starred: !profile.starred });
  } else if (flag === "snooze") {
    const active = profile.snoozedUntil !== null && new Date(profile.snoozedUntil).getTime() > Date.now();
    await store.setFileFlags(clientId, {
      snoozedUntil: active ? null : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    });
  }
  revalidatePath("/inbox");
  revalidatePath("/contacts");
}

export async function saveIdentity(formData: FormData) {
  const staff = await requireAccess("identity");
  const clientId = String(formData.get("clientId") ?? "");
  const attested = String(formData.get("attested") ?? "") === "yes";
  const store = getStore();
  await store.saveIdentity({
    profileId: clientId,
    attested,
    note: String(formData.get("note") ?? "").trim(),
    attestedAt: attested ? new Date().toISOString() : null,
    attestedBy: attested ? staff.id : null,
  });
  revalidatePath("/inbox");
  revalidatePath("/tasks");
  revalidatePath("/contacts");
  revalidatePath(`/contacts/${clientId}`);
}

export async function setTaskStatus(formData: FormData) {
  await requireProfile("staff");
  const taskId = String(formData.get("taskId") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!taskId || !isTaskStatus(status)) {
    return;
  }
  await getStore().setTaskStatus(taskId, status);
  revalidatePath("/tasks");
  revalidatePath("/tasks/table");
}

export async function saveTaskNote(formData: FormData) {
  await requireProfile("staff");
  const taskId = String(formData.get("taskId") ?? "");
  if (!taskId) {
    return;
  }
  await getStore().saveTaskNote(taskId, String(formData.get("note") ?? "").trim());
  revalidatePath("/tasks");
}

async function openFilingTypes(profileId: string, filingTypes: string[], entity: string) {
  const store = getStore();
  const catalog = await store.getFilingCatalog();
  const known = new Set(catalog.types.map((type) => type.id));
  const openedTypes = new Set<string>();
  const owned = (await store.listTeamReturns(profileId)).filter((row) => row.profileId === profileId);
  const active = owned.filter((row) => !row.archivedAt);
  const taxYear = active.reduce((year, row) => Math.max(year, row.taxYear), currentFilingYear());
  const matchesType = (row: { taxYear: number; filingTypeId?: string | null; taxpayerType: string }, filingTypeId: string) =>
    row.taxYear === taxYear && (row.filingTypeId || row.taxpayerType) === filingTypeId;
  for (const filingTypeId of filingTypes) {
    if (!known.has(filingTypeId)) continue;
    if (owned.some((row) => matchesType(row, filingTypeId))) continue;
    await store.createReturn({ profileId, taxYear, entity, taxpayerType: returnTaxpayerType(filingTypeId), filingTypeId, source: "inquiry", services: ["tax_return"] });
    openedTypes.add(filingTypeId);
  }
  const fresh = (await store.listTeamReturns(profileId)).filter((row) => row.profileId === profileId && !row.archivedAt && row.taxYear === taxYear);
  for (const filingTypeId of filingTypes) {
    if (!known.has(filingTypeId)) continue;
    const current = fresh.find((row) => (row.filingTypeId || row.taxpayerType) === filingTypeId);
    if (!current) continue;
    if (openedTypes.has(filingTypeId)) await syncReturn(current.id);
    if (current.desk.intakeAnswered && current.services.includes("tax_return")) continue;
    const saved = await store.updateWorkflow(current.id, {
      ...current,
      services: current.services.includes("tax_return") ? current.services : [...current.services, "tax_return"],
      desk: { ...current.desk, intakeAnswered: true, filingNeeds: [] },
    });
    if (!saved) throw new Error("This return changed. Refresh and try again.");
    revalidatePath(`/returns/${profileId}/${current.id}`);
  }
  revalidatePath("/contacts");
  revalidatePath(`/contacts/${profileId}`);
  revalidatePath("/returns");
  revalidatePath("/portal");
  revalidatePath("/portal/documents");
  await runProfileComplete(profileId);
}

export async function chooseFilingType(_state: { error: string | null }, data: FormData): Promise<{ error: string | null }> {
  const actor = await requireProfile();
  const store = getStore();
  const catalog = await store.getFilingCatalog();
  const filingTypes = orderedFilingTypes(data.getAll("taxpayerType").map((value) => String(value)), catalog.types.map((type) => type.id));
  const requestedId = String(data.get("returnId") ?? "");
  const requested = requestedId ? await store.getReturn(requestedId) : null;
  if (requested && actor.role === "client" && requested.profileId !== actor.id) return { error: "Return not found." };
  const profileId = actor.role === "client" ? actor.id : requested?.profileId;
  if (!profileId) return { error: "Return not found." };
  const profile = await store.getProfile(profileId);
  if (!profile || profile.role !== "client") return { error: "Return not found." };
  const entity = profile.name.trim() || profile.email;
  try {
    await store.updateProfile(profile.id, {
      name: profile.name,
      phone: profile.phone,
      address: profile.address,
      city: profile.city,
      state: profile.state,
      zip: profile.zip,
      taxpayerType: filingTypes.some(isTaxpayerType) ? primaryFilingType(filingTypes) : profile.taxpayerType,
      filingTypes,
      spouseName: profile.spouseName,
      taxYears: profile.taxYears,
    });
    await openFilingTypes(profile.id, filingTypes, entity);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not open those returns." };
  }
  return { error: null };
}

export async function saveIncomeScope(formData: FormData) {
  const profile = await requireProfile("client");
  const returnId = String(formData.get("returnId") ?? "");
  const selected = formData.getAll("need").map(String).filter(isFilingNeed).filter((need) => need === "farm" || need === "k1");
  const store = getStore();
  const item = await store.getReturn(returnId).then((row) => (row && row.profileId === profile.id ? row : null));
  if (!item || item.taxpayerType !== "individual") return;
  const filingNeeds = [...item.desk.filingNeeds.filter((need) => need !== "farm" && need !== "k1"), ...selected];
  const desk = { ...item.desk, filingNeeds };
  const saved = await store.updateWorkflow(returnId, { ...item, desk });
  if (!saved) return;
  await seedOrganizer(profile.id, returnId, await firmAuthorId(), item.filingTypeId || item.taxpayerType, desk);
  revalidatePath("/portal/documents");
  revalidatePath(`/returns/${profile.id}/${returnId}`);
}

async function firmAuthorId(): Promise<string> {
  const people = await getStore().listProfiles();
  const staff = people.find((person) => person.role === "staff" && isActiveStaff(person));
  if (!staff) throw new Error("The firm is not ready to open a return yet.");
  return staff.id;
}

async function openClientReturn(profile: Profile, taxYear: number, filingTypeId: string) {
  const store = getStore();
  const freshProfile = await store.getProfile(profile.id);
  if (!freshProfile || freshProfile.role !== "client") throw new Error("Return not found.");
  const catalog = await store.getFilingCatalog();
  const type = catalog.types.find((item) => item.id === filingTypeId && !item.retired);
  if (!type) throw new Error("That filing type is not available.");
  if (!Number.isInteger(taxYear) || taxYear < 1900 || taxYear > 9999) throw new Error("Enter a four-digit tax year.");
  const owned = (await store.listTeamReturns(freshProfile.id)).filter((row) => row.profileId === freshProfile.id);
  const prior = [...owned].sort((left, right) => right.taxYear - left.taxYear).find((row) => (row.filingTypeId || row.taxpayerType) === filingTypeId && !row.archivedAt);
  const entity = (prior?.entity || freshProfile.name.trim() || freshProfile.email).slice(0, 150);
  if (!entity) throw new Error("Add your name before opening a return.");
  const same = owned.find((row) => row.taxYear === taxYear && (row.filingTypeId || row.taxpayerType) === filingTypeId && row.entity.toLowerCase() === entity.toLowerCase());
  if (same && (same.archivedAt || same.stage === "canceled")) {
    if (same.stage !== "canceled" && !clientMayCancel(same.stage)) throw new Error("That year is already on file.");
    const stage = same.stage === "canceled" ? (same.desk.intakeAnswered ? "documents" : "lead") : same.stage;
    const restored = await store.updateWorkflow(same.id, { ...same, archivedAt: null, stage, waitingOn: null, nextAction: "" });
    if (!restored) throw new Error("This return changed. Refresh and try again.");
  } else if (!same) {
    await store.createReturn({
      profileId: freshProfile.id,
      taxYear,
      entity,
      taxpayerType: returnTaxpayerType(filingTypeId),
      filingTypeId,
      source: prior ? "returning" : "inquiry",
      services: prior?.services.includes("tax_return") ? prior.services : ["tax_return"],
    });
  }
  const current = (await store.listTeamReturns(freshProfile.id)).find((row) => row.profileId === freshProfile.id && !row.archivedAt && row.taxYear === taxYear && (row.filingTypeId || row.taxpayerType) === filingTypeId && row.entity.toLowerCase() === entity.toLowerCase());
  if (!current) throw new Error("Could not open the return.");
  const filingTypes = orderedFilingTypes([...(freshProfile.filingTypes ?? [freshProfile.taxpayerType]), filingTypeId], catalog.types.map((item) => item.id));
  await store.updateProfile(freshProfile.id, {
    name: freshProfile.name,
    phone: freshProfile.phone,
    address: freshProfile.address,
    city: freshProfile.city,
    state: freshProfile.state,
    zip: freshProfile.zip,
    taxpayerType: filingTypes.some(isTaxpayerType) ? primaryFilingType(filingTypes) : freshProfile.taxpayerType,
    filingTypes,
    spouseName: freshProfile.spouseName,
    taxYears: freshProfile.taxYears,
  });
  await syncClient(freshProfile.id);
  if (!current.desk.intakeAnswered || !current.services.includes("tax_return") || current.stage === "lead" || current.stage === "onboarding") {
    const saved = await store.updateWorkflow(current.id, {
      ...current,
      stage: current.stage === "lead" || current.stage === "onboarding" ? "documents" : current.stage,
      services: current.services.includes("tax_return") ? current.services : [...current.services, "tax_return"],
      desk: { ...current.desk, intakeAnswered: true, filingNeeds: [] },
    });
    if (!saved) throw new Error("This return changed. Refresh and try again.");
  }
  const opened = await store.getReturn(current.id) ?? current;
  await seedOrganizer(freshProfile.id, opened.id, await firmAuthorId(), filingTypeId, opened.desk);
  await syncReturn(opened.id);
  await syncRequestStage(freshProfile.id, opened.id);
  await runEnteredStage(opened.id);
  revalidateReturn(freshProfile.id, opened.id);
}

export async function addYearFilingType(_state: { error: string | null }, formData: FormData): Promise<{ error: string | null }> {
  try {
    const profile = await requireProfile("client");
    const taxYear = Number(formData.get("year"));
    const filingTypeId = String(formData.get("filingTypeId") ?? "");
    const store = getStore();
    const [catalog, owned] = await Promise.all([store.getFilingCatalog(), store.listTeamReturns(profile.id)]);
    const type = catalog.types.find((item) => item.id === filingTypeId && !item.retired);
    if (!type) return { error: "Choose a return type." };
    if (!Number.isInteger(taxYear) || taxYear < 1900 || taxYear > 9999) return { error: "Choose a tax year." };
    const open = owned.some((row) => row.profileId === profile.id && !row.archivedAt && row.stage !== "canceled" && row.taxYear === taxYear && (row.filingTypeId || row.taxpayerType) === filingTypeId);
    if (open) return { error: `You already have a ${type.label} return for ${taxYear}.` };
    await openClientReturn(profile, taxYear, filingTypeId);
    return { error: null };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not open that return." };
  }
}

export async function cancelClientReturn(_state: { error: string | null }, formData: FormData): Promise<{ error: string | null }> {
  try {
    const profile = await requireProfile("client");
    const id = String(formData.get("returnId") ?? "");
    const store = getStore();
    const current = await store.getReturn(id).then((row) => (row && row.profileId === profile.id && !row.archivedAt ? row : null));
    if (!current) return { error: "That return is no longer on your list." };
    if (!clientMayCancel(current.stage)) return { error: "The firm has already started this return. Ask them to close it." };
    await store.addMessage({
      profileId: profile.id,
      returnId: current.id,
      authorId: profile.id,
      authorRole: "client",
      kind: "event",
      body: `Cancelled the ${current.taxYear} return.`,
    });
    const saved = await store.updateWorkflow(current.id, {
      ...current,
      stage: "canceled",
      waitingOn: "staff",
      nextAction: "The client cancelled this return. Reopen it if they change their mind.",
    });
    if (!saved) return { error: "The return changed while you were cancelling it. Refresh and try again." };
    await syncReturn(current.id);
    await runReturnCancelled(current.id);
    const stillOpen = (await store.listTeamReturns(profile.id)).some((item) => item.profileId === profile.id && item.id !== current.id && !item.archivedAt && item.stage !== "canceled");
    if (!stillOpen) await refundEngagementFee(profile.id);
    await notifyClientActivity({ clientId: profile.id, returnId: current.id, activity: "canceled", what: `the ${current.taxYear} ${current.entity} return` });
    revalidateReturn(profile.id, current.id);
    return { error: null };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not cancel that return." };
  }
}

export async function saveFilingCatalog(_state: { error: string | null }, data: FormData): Promise<{ error: string | null }> {
  await requireOwnerOrAdmin();
  const raw = String(data.get("catalog") ?? "");
  if (raw.length > 100_000) return { error: "That catalog is too large." };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "Could not read the catalog." };
  }
  const catalog = parseFilingCatalog(parsed);
  const store = getStore();
  const [existing, team] = await Promise.all([store.getFilingCatalog(), store.listTeamReturns()]);
  if (!parsed || typeof parsed !== "object" || !("serviceCards" in parsed)) catalog.serviceCards = existing.serviceCards;
  const used = new Set(team.map((row) => row.filingTypeId || row.taxpayerType));
  for (const previous of existing.types) {
    if (catalog.types.some((type) => type.id === previous.id)) continue;
    if (isTaxpayerType(previous.id)) return { error: `Retire ${previous.label} instead of deleting it.` };
    if (used.has(previous.id)) return { error: `Retire ${previous.label}. A return already uses it.` };
  }
  await store.saveFilingCatalog(catalog);
  revalidatePath("/settings/filings");
  revalidatePath("/settings/pricing");
  revalidatePath("/portal/services");
  revalidatePath("/portal/documents");
  revalidatePath("/portal/profile");
  revalidatePath("/contacts");
  return { error: null };
}

export async function saveServiceCardImage(id: string, data: FormData): Promise<{ error: string | null; image: string | null }> {
  await requireOwnerOrAdmin();
  if (!isServiceCardId(id)) return { error: "That service was not found.", image: null };
  const file = data.get("image");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose an image.", image: null };
  const bytes = Buffer.from(await file.arrayBuffer());
  const store = getStore();
  let relative: string;
  try {
    relative = await store.saveServiceCardImage({ id, contentType: file.type, bytes });
    const catalog = await store.getFilingCatalog();
    catalog.serviceCards = catalog.serviceCards.map((card) => (card.id === id ? { ...card, image: relative } : card));
    await store.saveFilingCatalog(catalog);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not save that image.", image: null };
  }
  revalidatePath("/settings/pricing");
  revalidatePath("/portal/services");
  return { error: null, image: relative };
}

export async function clearServiceCardImage(id: string): Promise<{ error: string | null; image: string | null; imageAlt: string | null }> {
  await requireOwnerOrAdmin();
  if (!isServiceCardId(id)) return { error: "That service was not found.", image: null, imageAlt: null };
  const store = getStore();
  const catalog = await store.getFilingCatalog();
  const fallback = defaultServiceCards().find((card) => card.id === id);
  if (!fallback) return { error: "That service was not found.", image: null, imageAlt: null };
  await store.removeServiceCardImage(id);
  catalog.serviceCards = catalog.serviceCards.map((card) => (card.id === id ? { ...card, image: fallback.image, imageAlt: fallback.imageAlt } : card));
  await store.saveFilingCatalog(catalog);
  revalidatePath("/settings/pricing");
  revalidatePath("/portal/services");
  return { error: null, image: fallback.image, imageAlt: fallback.imageAlt };
}

export async function createTaxReturn(profileId: string, data: FormData) {
  await requireProfile("staff");
  const store = getStore();
  const client = await store.getProfile(profileId);
  const taxYear = Number(data.get("year"));
  const entity = String(data.get("entity") ?? "").trim();
  const taxpayerType = String(data.get("type") ?? "");
  if (client?.role !== "client" || !isTaxpayerType(taxpayerType) ||
      !Number.isInteger(taxYear) || taxYear < 1900 || taxYear > 9999 || !entity || entity.length > 150) {
    throw new Error("Enter the taxpayer name, return type, and four-digit tax year.");
  }
  await store.createReturn({ profileId, taxYear, entity, taxpayerType });
  const opened = (await store.listReturns(profileId)).find((item) => item.taxYear === taxYear && item.taxpayerType === taxpayerType && item.entity.toLowerCase() === entity.toLowerCase());
  if (opened) {
    await runEnteredStage(opened.id);
    await syncReturn(opened.id);
  }
  revalidatePath(`/contacts/${profileId}`);
  revalidatePath("/returns");
  revalidatePath("/portal");
}

export async function moveReturnStage(id: string, revision: number, stage: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const staff = await requireProfile("staff");
  if (!isStage(stage)) return { ok: false, error: "That stage is not on the desk." };
  const current = await getStore().getReturn(id);
  if (!current || current.revision !== revision) return { ok: false, error: "This return changed. Refresh and try the move again." };
  const forward = nextEngagementStage(current.stage, current.services);
  const back = sendBackTarget(current.stage);
  if (stage !== forward && stage !== back) return { ok: false, error: "Move a return one stage at a time." };
  const context = await gateContext(current.profileId, id);
  const profile = context.profile;
  const workflow = context.workflow;
  if (!profile || !workflow) return { ok: false, error: "Return not found." };
  if (stage === forward) {
    const blocker = advanceBlocker({ ...context, workflow, profile });
    if (blocker) return { ok: false, error: blocker };
    if (stage === "documents") await seedOrganizer(current.profileId, id, staff.id, current.filingTypeId || current.taxpayerType, current.desk, current.services);
  } else {
    const blocker = sendBackBlocker(current.stage, context.filings);
    if (blocker) return { ok: false, error: blocker };
  }
  const derived = deriveStage({ ...current, stage }, context.threads);
  const now = new Date().toISOString();
  const leavingReview = current.stage === "review" && stage === forward;
  const leavingDelivery = current.stage === "delivery" && stage === forward;
  const saved = await context.store.updateWorkflow(id, {
    ...current,
    revision,
    stage,
    waitingOn: derived.waitingOn,
    nextAction: derived.nextAction || current.nextAction,
    reviewerId: leavingReview ? staff.id : stage === back ? null : current.reviewerId,
    reviewedAt: leavingReview ? now : stage === back ? null : current.reviewedAt,
    deliveredAt: leavingDelivery ? now : current.deliveredAt,
    archivedAt: leavingDelivery ? now : current.archivedAt,
  });
  if (!saved) return { ok: false, error: "This return changed. Refresh and try the move again." };
  await runEnteredStage(id);
  if (stage === back) {
    await context.store.addMessage({
      profileId: current.profileId,
      returnId: id,
      authorId: staff.id,
      authorRole: "staff",
      kind: "note",
      body: `Sent back to ${stages[stage]} from the desk.`,
    });
  }
  if (leavingDelivery) {
    await context.store.addMessage({
      profileId: current.profileId,
      returnId: id,
      authorId: staff.id,
      authorRole: "staff",
      kind: "event",
      body: "Delivered the return and archived the file.",
    });
  }
  await syncReturn(id);
  revalidateReturn(current.profileId, id);
  return { ok: true };
}

function workflowDestination(data: FormData): string {
  const value = String(data.get("returnTo") ?? "");
  if (value === "/tasks/table" || value === "/returns") return value;
  if (/^\/returns\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/i.test(value)) return value;
  return "/returns";
}

export async function saveReturnWorkflow(id: string, revision: number, data: FormData) {
  const staff = await requireProfile("staff");
  const store = getStore();
  const current = await store.getReturn(id);
  const returnTo = workflowDestination(data);
  if (!current || current.revision !== revision) redirect(`${returnTo}?conflict=1`);
  const owner = data.has("owner") ? String(data.get("owner") ?? "") || null : current.owner ?? null;
  const due = data.has("due") ? String(data.get("due") ?? "") || null : current.due ?? null;
  const nextAction = data.has("nextAction") ? String(data.get("nextAction") ?? "").trim() : current.nextAction;
  const reviewerId = data.has("reviewer") ? String(data.get("reviewer") ?? "") || null : current.reviewerId ?? null;
  const parsedDate = due && new Date(due + "T00:00:00Z");
  if (nextAction.length > 500 || (parsedDate && (!Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== due))) {
    throw new Error("Check the due date and the handoff note.");
  }
  if (owner) await requireActiveStaff(owner);
  if (reviewerId) await requireActiveStaff(reviewerId);
  const ownerChanged = (current.owner ?? null) !== owner;
  const dueChanged = (current.due ?? null) !== due;
  const reviewerChanged = (current.reviewerId ?? null) !== reviewerId;
  const saved = await store.updateWorkflow(id, { ...current, revision, owner, due, nextAction, reviewerId });
  if (saved && (ownerChanged || dueChanged || reviewerChanged)) {
    const parts: string[] = [];
    if (ownerChanged) {
      const person = owner ? await store.getProfile(owner) : null;
      parts.push(owner ? `Assigned preparer ${person?.name || person?.email || "a teammate"}` : "Cleared the preparer");
    }
    if (reviewerChanged) {
      const person = reviewerId ? await store.getProfile(reviewerId) : null;
      parts.push(reviewerId ? `Assigned reviewer ${person?.name || person?.email || "a teammate"}` : "Cleared the reviewer");
    }
    if (dueChanged) parts.push(due ? `Set the due date to ${due}` : "Cleared the due date");
    const note = `${parts.join(". ")}.`;
    await store.addMessage({
      profileId: current.profileId,
      returnId: id,
      authorId: staff.id,
      authorRole: "staff",
      kind: "note",
      body: note,
    });
    const assigned = (ownerChanged && owner) || (reviewerChanged && reviewerId);
    const client = assigned ? await store.getProfile(current.profileId) : null;
    const clientName = client?.name || client?.email || current.entity;
    if (ownerChanged && owner) {
      await notifyAssignment({
        staffId: owner,
        actorId: staff.id,
        clientName,
        profileId: current.profileId,
        returnId: id,
        year: current.taxYear,
        entity: current.entity,
      });
    }
    if (reviewerChanged && reviewerId) {
      await notifyReviewer({
        staffId: reviewerId,
        actorId: staff.id,
        clientName,
        profileId: current.profileId,
        returnId: id,
        year: current.taxYear,
        entity: current.entity,
      });
    }
  }
  await syncReturn(id);
  revalidatePath("/returns");
  revalidatePath("/tasks");
  revalidatePath("/tasks/table");
  revalidatePath(`/returns/${current.profileId}/${id}`);
  if (!saved) redirect(`${returnTo}?conflict=1`);
}

const bulkLimit = 100;

function countOf(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export async function bulkUpdateReturns(data: FormData): Promise<FormResult> {
  const staff = await requireProfile("staff");
  const ids = [...new Set(data.getAll("returnId").map(String).filter(Boolean))];
  if (ids.length === 0) return { error: "Tick the returns to change first." };
  if (ids.length > bulkLimit) return { error: `Change up to ${bulkLimit} returns at a time.` };
  const store = getStore();
  const intent = String(data.get("intent") ?? "");
  if (intent === "tag") {
    const tagId = String(data.get("tagId") ?? "");
    const tag = (await store.listTags()).find((item) => item.id === tagId);
    if (!tag) return { error: "Choose a tag." };
    let added = 0;
    for (const id of ids) {
      const item = await store.getReturn(id);
      if (!item) continue;
      const saved = await store.addReturnTag(id, tag.id);
      if ("error" in saved) return { error: saved.error };
      if (!saved.created) continue;
      added += 1;
      await runTagChange(id, tag.id, "added", saved.createdAt);
      revalidatePath(`/returns/${item.profileId}/${id}`);
    }
    revalidatePath("/returns");
    return { error: null, notice: added ? `Tagged ${countOf(added, "return", "returns")} ${tag.name}.` : `Those returns already had the ${tag.name} tag.` };
  }
  if (intent !== "assign") return { error: "Choose what to change." };
  const owner = String(data.get("owner") ?? "") || null;
  try {
    if (owner) await requireActiveStaff(owner);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Choose a staff member." };
  }
  const person = owner ? await store.getProfile(owner) : null;
  const who = person?.name || person?.email || "a teammate";
  let changed = 0;
  let missed = 0;
  for (const id of ids) {
    const current = await store.getReturn(id);
    if (!current) {
      missed += 1;
      continue;
    }
    if ((current.owner ?? null) === owner) continue;
    const saved = await store.updateWorkflow(id, { ...current, owner });
    if (!saved) {
      missed += 1;
      continue;
    }
    changed += 1;
    await store.addMessage({
      profileId: current.profileId,
      returnId: id,
      authorId: staff.id,
      authorRole: "staff",
      kind: "note",
      body: owner ? `Assigned preparer ${who}.` : "Cleared the preparer.",
    });
    if (owner) {
      const client = await store.getProfile(current.profileId);
      await notifyAssignment({
        staffId: owner,
        actorId: staff.id,
        clientName: client?.name || client?.email || current.entity,
        profileId: current.profileId,
        returnId: id,
        year: current.taxYear,
        entity: current.entity,
      });
    }
    await syncReturn(id);
    revalidatePath(`/returns/${current.profileId}/${id}`);
  }
  revalidatePath("/returns");
  revalidatePath("/tasks");
  revalidatePath("/tasks/table");
  const done = owner ? `Assigned ${countOf(changed, "return", "returns")} to ${who}.` : `Cleared the preparer on ${countOf(changed, "return", "returns")}.`;
  return missed ? { error: `${done} ${countOf(missed, "return", "returns")} changed while you were working. Refresh and try those again.` } : { error: null, notice: done };
}

export async function deleteStaffReturn(id: string, revision: number) {
  const staff = await requireProfile("staff");
  const store = getStore();
  const current = await store.getReturn(id);
  if (!current || current.revision !== revision) redirect("/returns?conflict=1");
  if (shownStage(current) === "canceled") {
    revalidatePath("/returns");
    return;
  }
  await store.addMessage({
    profileId: current.profileId,
    returnId: id,
    authorId: staff.id,
    authorRole: "staff",
    kind: "event",
    body: `Closed the ${current.taxYear} file.`,
  });
  const saved = await store.updateWorkflow(id, {
    ...current,
    revision,
    stage: "canceled",
    waitingOn: null,
    nextAction: "The firm closed this file.",
  });
  await syncReturn(id);
  revalidateReturn(current.profileId, id);
  if (!saved) redirect("/returns?conflict=1");
}

export async function reopenStaffReturn(id: string, revision: number) {
  const staff = await requireProfile("staff");
  const store = getStore();
  const current = await store.getReturn(id);
  if (!current || current.revision !== revision) redirect("/returns?conflict=1");
  if (shownStage(current) !== "canceled") {
    revalidatePath("/returns");
    return;
  }
  await store.addMessage({
    profileId: current.profileId,
    returnId: id,
    authorId: staff.id,
    authorRole: "staff",
    kind: "event",
    body: `Reopened the ${current.taxYear} file.`,
  });
  const saved = await store.updateWorkflow(id, {
    ...current,
    revision,
    stage: current.stage === "canceled" ? "documents" : current.stage,
    archivedAt: null,
    waitingOn: "staff",
    nextAction: "Reopened. Confirm the stage and the next step.",
  });
  await syncReturn(id);
  revalidateReturn(current.profileId, id);
  if (!saved) redirect("/returns?conflict=1");
}

function selectedServices(data: FormData) {
  return serviceLines.filter((line) => data.getAll("services").includes(line));
}

function choicesFromForm(data: FormData, current: ServiceChoices): ServiceChoices {
  const months = Number(data.get("bookkeepingMonths"));
  const forms = Number(data.get("payrollForms"));
  const tier = String(data.get("bookkeepingTier") ?? "");
  return {
    bookkeepingMonths: data.has("bookkeepingMonths") && Number.isInteger(months) && months >= 1 && months <= 12 ? months : current.bookkeepingMonths,
    bookkeepingTier: isBookkeepingTier(tier) ? tier : current.bookkeepingTier,
    payrollForms: data.has("payrollForms") && Number.isInteger(forms) && forms >= 0 && forms <= 500 ? forms : current.payrollForms,
    auditRequested: data.has("audit") ? data.getAll("audit").includes("yes") : current.auditRequested,
  };
}

async function coverEngagementLetter(profileId: string) {
  const store = getStore();
  const returns = (await store.listTeamReturns(profileId)).filter((item) => item.profileId === profileId && !item.archivedAt);
  for (const item of returns) {
    const services = item.services.length > 0 ? [...item.services] : ["tax_return" as const];
    await store.updateWorkflow(item.id, { ...item, desk: { ...item.desk, letterServices: services } });
  }
}

function postedLines(data: FormData): QuoteLine[] | null {
  const keys = data.getAll("lineKey").map((value) => String(value));
  if (keys.length === 0) return null;
  const labels = data.getAll("lineLabel").map((value) => String(value));
  const quantities = data.getAll("lineQuantity").map((value) => Number(value));
  const calculated = data.getAll("lineCalculated").map((value) => Number(value));
  const amounts = data.getAll("lineAmount").map((value) => amountCents(String(value)));
  const lines: QuoteLine[] = [];
  keys.forEach((key, index) => {
    const amount = amounts[index];
    const quantity = Number.isInteger(quantities[index]) ? Math.max(1, quantities[index] ?? 1) : 1;
    const baseline = Number.isInteger(calculated[index]) ? calculated[index] : null;
    if (amount == null) return;
    const staff = baseline == null || amount !== baseline;
    lines.push({
      key: key.slice(0, 40),
      label: (labels[index] || "Fee").slice(0, 120),
      quantity,
      unitCents: Math.round(amount / quantity),
      amountCents: amount,
      source: staff ? "staff" : "calculated",
      needsPrice: false,
    });
  });
  const extraLabel = String(data.get("extraLabel") ?? "").trim();
  const extraAmount = amountCents(String(data.get("extraAmount") ?? ""));
  if (extraLabel && extraAmount != null && extraAmount > 0) {
    lines.push({
      key: `staff-${lines.length + 1}`,
      label: extraLabel.slice(0, 120),
      quantity: 1,
      unitCents: extraAmount,
      amountCents: extraAmount,
      source: "staff",
      needsPrice: false,
    });
  }
  return lines;
}

function amountCents(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [whole, fraction = ""] = trimmed.split(".");
  const cents = Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
  return Number.isSafeInteger(cents) ? cents : null;
}

async function gateContext(profileId: string, returnId: string) {
  const store = getStore();
  const [profile, signatures, messages, authorizations, invoices, filings, found, catalog] = await Promise.all([
    store.getProfile(profileId),
    store.listSignatures(profileId),
    store.listMessages(profileId),
    store.listAuthorizations(returnId),
    store.listInvoices(returnId),
    store.listFilings(returnId),
    store.getReturn(returnId),
    store.getFilingCatalog(),
  ]);
  const workflow = found && found.profileId === profileId ? found : null;
  const threads = requestThreads(messages.filter((row) => row.returnId === returnId));
  return { store, profile, signatures, messages, authorizations, invoice: invoiceForGate(invoices), filings, workflow, threads, catalog };
}

export async function sendOrganizer(profileId: string, returnId: string) {
  const staff = await requireProfile("staff");
  const store = getStore();
  const [profile, found] = await Promise.all([store.getProfile(profileId), store.getReturn(returnId)]);
  const item = found?.profileId === profileId ? found : null;
  if (!profile || profile.role !== "client" || !item) throw new Error("Return not found.");
  if (item.stage !== "documents") throw new Error("The organizer is part of document collection.");
  await seedOrganizer(profileId, returnId, staff.id, item.filingTypeId || item.taxpayerType, item.desk, item.services);
  await syncRequestStage(profileId, returnId);
  revalidateReturn(profileId, returnId);
}

export async function saveReturnDesk(profileId: string, returnId: string, revision: number, data: FormData) {
  const staff = await requireProfile("staff");
  const store = getStore();
  const current = await store.getReturn(returnId).then((row) => (row && row.profileId === profileId ? row : null));
  if (!current || current.revision !== revision) redirect(`/returns/${profileId}/${returnId}?conflict=1`);
  const intent = String(data.get("intent") ?? "");
  const desk = {
    ...current.desk,
    preparationChecks: { ...current.desk.preparationChecks },
    reviewChecks: { ...current.desk.reviewChecks },
    issues: [...current.desk.issues],
  };
  let note = "";
  let reviewerId = current.reviewerId;
  let stage = current.stage;
  if (intent === "check") {
    const area = String(data.get("area") ?? "");
    const key = String(data.get("key") ?? "");
    const done = String(data.get("done") ?? "") === "1";
    const items = area === "preparation"
      ? preparationChecklist(current.taxpayerType)
      : area === "review"
        ? reviewChecklist(current.taxpayerType)
        : null;
    const item = items?.find((row) => row.key === key);
    if (!item) throw new Error("That checklist item is not on this return.");
    const record = { done, at: done ? new Date().toISOString() : null };
    if (area === "preparation") desk.preparationChecks[key] = record;
    else desk.reviewChecks[key] = record;
    note = `${area === "preparation" ? "Preparation checklist" : "Review checklist"}: ${item.label} ${done ? "marked done" : "reopened"}.`;
  } else if (intent === "software") {
    const softwareName = String(data.get("softwareName") ?? "").trim();
    const softwareReference = String(data.get("softwareReference") ?? "").trim();
    const softwareStatus = String(data.get("softwareStatus") ?? "").trim();
    if (softwareName.length > 80 || softwareReference.length > 80 || softwareStatus.length > 80) throw new Error("Use 80 characters or fewer.");
    desk.softwareName = softwareName;
    desk.softwareReference = softwareReference;
    desk.softwareStatus = softwareStatus;
    note = "Tax software reference saved.";
  } else if (intent === "issue") {
    const area = String(data.get("area") ?? "");
    const title = String(data.get("title") ?? "").trim();
    const detail = String(data.get("detail") ?? "").trim();
    const priority = String(data.get("priority") ?? "");
    const assigneeId = String(data.get("assignee") ?? "");
    if (area !== "preparation" && area !== "review") throw new Error("Choose where this issue belongs.");
    if (!title || title.length > 120 || detail.length > 1000) throw new Error("Enter a title for the issue.");
    if (priority !== "low" && priority !== "normal" && priority !== "high") throw new Error("Choose a priority.");
    if (assigneeId) await requireActiveStaff(assigneeId);
    desk.issues.push({
      id: randomUUID(),
      area,
      title,
      detail,
      priority,
      assigneeId: assigneeId || null,
      blocking: data.get("blocking") === "1",
      status: "open",
      checkKey: null,
      createdAt: new Date().toISOString(),
      resolvedAt: null,
    });
    note = `${area === "review" ? "Review correction" : "Preparation issue"}: ${title}.`;
  } else if (intent === "resolve" || intent === "reopen") {
    const id = String(data.get("id") ?? "");
    const issue = desk.issues.find((row) => row.id === id);
    if (!issue) throw new Error("That issue is no longer on this return.");
    issue.status = intent === "resolve" ? "resolved" : "open";
    issue.resolvedAt = intent === "resolve" ? new Date().toISOString() : null;
    note = `${issue.area === "review" ? "Review correction" : "Preparation issue"}: ${issue.title} ${intent === "resolve" ? "resolved" : "reopened"}.`;
  } else if (intent === "reviewer") {
    const nextReviewer = String(data.get("reviewer") ?? "");
    if (nextReviewer) await requireActiveStaff(nextReviewer);
    reviewerId = nextReviewer || null;
    const person = nextReviewer ? await store.getProfile(nextReviewer) : null;
    note = nextReviewer ? `Assigned reviewer ${person?.name || person?.email || "a teammate"}.` : "Cleared the reviewer.";
  } else if (intent === "reopen-review") {
    desk.reviewedVersion = null;
    if (current.stage !== "lead" && current.stage !== "onboarding" && current.stage !== "documents" && current.stage !== "preparation" && current.stage !== "review") {
      stage = "review";
    }
    note = "Review reopened.";
  } else {
    throw new Error("That update is not available.");
  }
  const saved = await store.updateWorkflow(returnId, { ...current, revision, reviewerId, stage, desk });
  if (!saved) redirect(`/returns/${profileId}/${returnId}?conflict=1`);
  if (note) {
    await store.addMessage({
      profileId,
      returnId,
      authorId: staff.id,
      authorRole: "staff",
      kind: "note",
      body: note,
    });
    await notifyNoteMentions({ authorId: staff.id, clientId: profileId, body: note, href: `${siteUrl}/returns/${profileId}/${returnId}` });
    if (intent === "reviewer" && reviewerId && reviewerId !== current.reviewerId) {
      const client = await store.getProfile(profileId);
      await notifyReviewer({
        staffId: reviewerId,
        actorId: staff.id,
        clientName: client?.name || client?.email || current.entity,
        profileId,
        returnId,
        year: current.taxYear,
        entity: current.entity,
      });
    }
  }
  if (stage !== current.stage) await runEnteredStage(returnId);
  revalidateReturn(profileId, returnId);
}

export async function setServiceWork(id: string, revision: number, data: FormData) {
  await requireProfile("staff");
  const store = getStore();
  const current = await store.getReturn(id);
  if (!current || current.revision !== revision) redirect("/returns?conflict=1");
  const active = serviceWorkItems(current.services, current.desk.serviceChoices, current.desk.serviceWork);
  if (active.length === 0) throw new Error("This file has no services to track.");
  const serviceWork: ServiceWork = {};
  for (const item of active) {
    const value = String(data.get(item.id) ?? "");
    if (!isServiceWorkState(value)) throw new Error("Choose a status for each service.");
    serviceWork[item.id] = value;
  }
  const saved = await store.updateWorkflow(id, { ...current, revision, desk: { ...current.desk, serviceWork } });
  revalidateReturn(current.profileId, id);
  if (!saved) redirect(`/returns/${current.profileId}/${id}?conflict=1`);
}

export async function manageSubscription(profileId: string, _state: FormResult, data: FormData): Promise<FormResult> {
  const staff = await requireProfile("staff");
  if (!isOwnerOrAdmin(staff) || !canView(staff, "billing")) return { error: lockedMessage("billing") };
  const store = getStore();
  const client = await store.getProfile(profileId);
  if (!client || client.role !== "client") return { error: "Client not found." };
  const change = String(data.get("change") ?? "");
  try {
    if (change === "cancel") {
      await cancelBookkeepingSubscription(profileId);
    } else if (change === "start" || change === "change") {
      const tier = String(data.get("tier") ?? "");
      if (!isBookkeepingTier(tier)) return { error: "Choose a bookkeeping level." };
      const custom = parseDollars(String(data.get("amount") ?? ""));
      const catalog = await store.getFilingCatalog();
      const amount = subscriptionAmount(catalog.rates, tier, custom);
      if (amount === null) return { error: "Enter the monthly amount for full-service bookkeeping." };
      if (change === "start") await startBookkeepingSubscription(profileId, tier, amount);
      else await changeBookkeepingSubscription(profileId, tier, amount);
    } else {
      return { error: "Choose a change." };
    }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "The subscription could not be updated." };
  }
  const open = (await store.listTeamReturns(profileId)).filter((item) => item.profileId === profileId && !item.archivedAt && item.services.includes("bookkeeping"));
  for (const item of open) await draftEngagementInvoice(item.id);
  revalidatePath(`/contacts/${profileId}`);
  return { error: null };
}

export async function confirmEngagementFeeRefund(profileId: string): Promise<FormResult> {
  const staff = await requireProfile("staff");
  if (!isOwnerOrAdmin(staff) || !canView(staff, "billing")) return { error: lockedMessage("billing") };
  try {
    await markEngagementFeeRefunded(profileId);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "The refund could not be recorded." };
  }
  await getStore().addMessage({ profileId, authorId: staff.id, authorRole: "staff", kind: "event", body: "Recorded the engagement fee refund." });
  revalidatePath(`/contacts/${profileId}`);
  return { error: null };
}
export async function changeDocumentSet(id: string, revision: number, data: FormData): Promise<FormResult> {
  const staff = await requireProfile("staff");
  if (!canView(staff, "documents")) return { error: lockedMessage("documents") };
  const store = getStore();
  const current = await store.getReturn(id);
  if (!current || current.revision !== revision) return { error: "This file changed. Refresh and try again." };
  const change = String(data.get("change") ?? "");
  const title = String(data.get("title") ?? "").trim().slice(0, 120);
  if (!title) return { error: "Name the document." };
  const { added, removed } = current.desk.documentOverrides;
  let next: DocumentOverrides;
  if (change === "add") {
    const kind = String(data.get("kind") ?? "other");
    if (!isDocumentKind(kind)) return { error: "Choose a document type." };
    if (added.length >= documentOverrideLimit) return { error: `A file can have at most ${documentOverrideLimit} added documents.` };
    const request = { kind, title, detail: String(data.get("detail") ?? "").trim().slice(0, 500), required: data.get("required") === "yes" };
    next = { added: [...added.filter((item) => item.title !== title), request], removed: removed.filter((item) => item !== title) };
  } else if (change === "remove") {
    const wasAdded = added.some((item) => item.title === title);
    if (!wasAdded && removed.length >= documentOverrideLimit) return { error: `A file can have at most ${documentOverrideLimit} removed documents.` };
    next = { added: added.filter((item) => item.title !== title), removed: wasAdded || removed.includes(title) ? removed : [...removed, title] };
  } else if (change === "restore") {
    next = { added, removed: removed.filter((item) => item !== title) };
  } else {
    return { error: "Choose a change." };
  }
  const saved = await store.updateWorkflow(id, { ...current, revision, desk: { ...current.desk, documentOverrides: next } });
  if (!saved) return { error: "This file changed. Refresh and try again." };
  revalidateReturn(current.profileId, id);
  return { error: null };
}

export async function saveEngagementFacts(id: string, revision: number, data: FormData) {
  await requireProfile("staff");
  const source = String(data.get("source") ?? "");
  if (!isLeadSource(source)) throw new Error("Choose how this client arrived.");
  const store = getStore();
  const current = await store.getReturn(id);
  if (!current || current.revision !== revision) redirect("/returns?conflict=1");
  const services = selectedServices(data);
  const choices = choicesFromForm(data, current.desk.serviceChoices);
  const saved = await store.updateWorkflow(id, {
    ...current,
    revision,
    source,
    services,
    desk: {
      ...current.desk,
      serviceChoices: choices,
      serviceSavedAt: services.length > 0 ? new Date().toISOString() : current.desk.serviceSavedAt,
      serviceWork: mergeServiceWork(services, choices, current.desk.serviceWork),
    },
  });
  if (saved) await draftEngagementInvoice(id);
  revalidateReturn(current.profileId, id);
  if (!saved) redirect(`/returns/${current.profileId}/${id}?conflict=1`);
}

export async function advanceEngagement(id: string, revision: number, data: FormData) {
  const staff = await requireProfile("staff");
  const note = String(data.get("note") ?? "").trim();
  if (note.length > 500) throw new Error("Use 500 characters or fewer.");
  const current = await getStore().getReturn(id);
  if (!current || current.revision !== revision) redirect("/returns?conflict=1");
  const context = await gateContext(current.profileId, id);
  const profile = context.profile;
  const workflow = context.workflow;
  if (!profile || !workflow) throw new Error("Return not found.");
  const blocker = advanceBlocker({ ...context, workflow, profile, note });
  if (blocker) throw new Error(blocker);
  const gate = { ...context, workflow, profile, note };
  const desk = { ...current.desk, issues: [...current.desk.issues] };
  if (current.stage === "preparation") {
    const lines = preparationBlockers(gate);
    if (lines.length > 0) throw new Error(lines.join(" "));
    desk.preparedVersion = current.returnVersion;
  }
  if (current.stage === "review") {
    const lines = reviewBlockers(gate);
    if (lines.length > 0) throw new Error(lines.join(" "));
    desk.reviewedVersion = current.returnVersion;
  }
  const stage = nextEngagementStage(current.stage, current.services);
  if (!stage) throw new Error("This engagement has no further stage.");
  if (stage === "documents") await seedOrganizer(current.profileId, id, staff.id, current.filingTypeId || current.taxpayerType, current.desk, current.services);
  const messages = await context.store.listMessages(current.profileId);
  const derived = deriveStage({ ...current, stage }, requestThreads(messages.filter((row) => row.returnId === id)));
  const now = new Date().toISOString();
  const saved = await context.store.updateWorkflow(id, {
    ...current,
    revision,
    stage,
    waitingOn: derived.waitingOn,
    nextAction: note || derived.nextAction,
    reviewerId: current.stage === "review" ? staff.id : current.reviewerId,
    reviewedAt: current.stage === "review" ? now : current.reviewedAt,
    deliveredAt: current.stage === "delivery" ? now : current.deliveredAt,
    archivedAt: current.stage === "delivery" ? now : current.archivedAt,
    desk,
  });
  if (!saved) redirect(`/returns/${current.profileId}/${id}?conflict=1`);
  await runEnteredStage(id);
  if (current.stage === "preparation") {
    const reviewer = current.reviewerId ? await context.store.getProfile(current.reviewerId) : null;
    const who = reviewer ? ` Assigned reviewer ${reviewer.name || reviewer.email}.` : " No reviewer is assigned yet.";
    await context.store.addMessage({
      profileId: current.profileId, returnId: id, authorId: staff.id, authorRole: "staff", kind: "note",
      body: `Preparation submitted for version ${current.returnVersion}.${who}`,
    });
  }
  if (current.stage === "review" && note) {
    await context.store.addMessage({
      profileId: current.profileId, returnId: id, authorId: staff.id, authorRole: "staff", kind: "note",
      body: `Reviewer approval: ${note}`,
    });
  }
  if (current.stage === "delivery") {
    await context.store.addMessage({
      profileId: current.profileId, returnId: id, authorId: staff.id, authorRole: "staff", kind: "event",
      body: "Delivered the return and archived the file.",
    });
  }
  await syncReturn(id);
  revalidateReturn(current.profileId, id);
}

export async function sendBackEngagement(id: string, revision: number, data: FormData) {
  const staff = await requireProfile("staff");
  const reason = String(data.get("reason") ?? "").trim();
  if (!reason || reason.length > 500) throw new Error("Say what has to change.");
  const store = getStore();
  const current = await store.getReturn(id);
  if (!current || current.revision !== revision) redirect("/returns?conflict=1");
  const filings = await store.listFilings(id);
  const blocker = sendBackBlocker(current.stage, filings);
  if (blocker) throw new Error(blocker);
  const stage = sendBackTarget(current.stage);
  if (!stage) throw new Error("This stage cannot be sent back.");
  const messages = await store.listMessages(current.profileId);
  const derived = deriveStage({ ...current, stage }, requestThreads(messages.filter((row) => row.returnId === id)));
  const correction: DeskIssue = {
    id: randomUUID(),
    area: "review",
    title: reason.slice(0, 120),
    detail: reason,
    priority: "high",
    assigneeId: current.owner,
    blocking: true,
    status: "open",
    checkKey: null,
    createdAt: new Date().toISOString(),
    resolvedAt: null,
  };
  const saved = await store.updateWorkflow(id, {
    ...current,
    revision,
    stage,
    waitingOn: derived.waitingOn,
    nextAction: reason,
    desk: {
      ...current.desk,
      preparedVersion: null,
      reviewedVersion: null,
      reviewPass: current.stage === "review" ? Math.min(current.desk.reviewPass + 1, 5) : current.desk.reviewPass,
      reviewChecks: current.stage === "review" ? {} : current.desk.reviewChecks,
      issues: [...current.desk.issues, correction],
    },
  });
  if (!saved) redirect(`/returns/${current.profileId}/${id}?conflict=1`);
  await runEnteredStage(id);
  await store.addMessage({
    profileId: current.profileId, returnId: id, authorId: staff.id, authorRole: "staff", kind: "note",
    body: `Review correction: ${reason} Sent back to ${stages[stage]}.`,
  });
  await syncReturn(id);
  revalidateReturn(current.profileId, id);
}

export async function saveReturnFigures(profileId: string, returnId: string, revision: number, data: FormData) {
  await requireProfile("staff");
  const agiRaw = String(data.get("agi") ?? "").trim();
  const federalRaw = String(data.get("federal") ?? "").trim();
  const directionRaw = String(data.get("direction") ?? "");
  const agiCents = agiRaw ? parseDollars(agiRaw) : null;
  const federalCents = federalRaw ? parseDollars(federalRaw) : null;
  if (agiRaw && agiCents == null) throw new Error("Enter AGI as a dollar amount.");
  if ((federalRaw || directionRaw) && (federalCents == null || (directionRaw !== "refund" && directionRaw !== "due"))) {
    throw new Error("Enter the federal result as a refund or a balance due.");
  }
  const direction: FederalDirection | null = federalCents == null ? null : directionRaw === "refund" ? "refund" : "due";
  const store = getStore();
  const current = await store.getReturn(returnId).then((row) => (row && row.profileId === profileId ? row : null));
  if (!current || current.revision !== revision) throw new Error("This return changed. Refresh and try again.");
  const saved = await store.updateWorkflow(returnId, {
    ...current,
    revision,
    desk: { ...current.desk, agiCents, federalCents, federalDirection: direction },
  });
  if (!saved) throw new Error("This return changed. Refresh and try again.");
  await syncReturn(returnId);
  revalidateReturn(profileId, returnId);
}

export async function saveInvoiceRecord(profileId: string, returnId: string, data: FormData) {
  await requireAccess("billing");
  const status = String(data.get("status") ?? "");
  const instructions = String(data.get("instructions") ?? "").trim();
  const lines = postedLines(data);
  const cents = lines ? quoteTotal(lines) : amountCents(String(data.get("amount") ?? ""));
  if (!isInvoiceStatus(status) || cents == null || instructions.length > 1000) {
    throw new Error("Enter the fee, the invoice status, and payment instructions.");
  }
  const store = getStore();
  const item = await store.getReturn(returnId).then((row) => (row && row.profileId === profileId ? row : null));
  if (!item) throw new Error("Return not found.");
  const invoices = await store.listInvoices(returnId);
  const requestedId = String(data.get("invoiceId") ?? "");
  const currentInvoice = invoices.find((row) => row.id === requestedId) ?? invoices.find((row) => row.status === "draft") ?? invoices[0] ?? null;
  const connected = await invoicingConnected();
  const nextStatus = nextInvoiceStatus({ connected, requested: status, current: currentInvoice?.status ?? null });
  if (nextStatus === "sent" && lines && lines.length > 0) {
    const letterSigned = (await store.listSignatures(profileId)).some((signature) => signature.kind === "engagement");
    const block = quoteApprovalBlock(lines, item.desk.letterServices, letterSigned);
    if (block) throw new Error(block);
  }
  await store.saveInvoice({
    id: currentInvoice?.id,
    returnId,
    amountCents: cents,
    status: nextStatus,
    instructions,
    lines: lines ?? currentInvoice?.lines ?? [],
  });
  if (nextStatus === "waived") {
    if (currentInvoice) await withdrawInvoice(returnId, currentInvoice.id);
  } else {
    await syncInvoiceDraft(returnId);
  }
  revalidateReturn(profileId, returnId);
}

async function saveServiceContact(actor: Profile, profile: Profile, data: FormData) {
  if (!data.has("address")) return;
  if (String(data.get("taxId") ?? "").trim() && !canView(actor, "identity", profile.id)) throw new Error(lockedMessage("identity"));
  const name = String(data.get("contactName") ?? "").trim() || profile.name;
  const phone = String(data.get("phone") ?? "").trim();
  const address = String(data.get("address") ?? "").trim();
  const city = String(data.get("city") ?? "").trim();
  const state = String(data.get("state") ?? "").trim().toUpperCase();
  const zip = String(data.get("zip") ?? "").trim();
  const rawTaxId = String(data.get("taxId") ?? "").trim();
  const taxDigits = rawTaxId.replace(/\D/g, "");
  if (!name) throw new Error("Enter the legal name.");
  if (!address) throw new Error("Enter the street address.");
  if (phone.replace(/\D/g, "").length < 10) throw new Error("Enter a 10-digit phone number.");
  if (state && !/^[A-Z]{2}$/.test(state)) throw new Error("Use the two-letter state abbreviation.");
  if (zip && !/^\d{5}(-\d{4})?$/.test(zip)) throw new Error("Enter a 5-digit ZIP code.");
  if (rawTaxId && taxDigits.length !== 9) throw new Error("Enter the 9-digit taxpayer ID.");
  if (!rawTaxId && !profile.taxIdLast4) throw new Error("Enter the 9-digit taxpayer ID.");
  await getStore().updateProfile(profile.id, {
    name,
    phone,
    address,
    city,
    state,
    zip,
    taxpayerType: profile.taxpayerType,
    filingTypes: profile.filingTypes,
    spouseName: profile.spouseName,
    taxYears: profile.taxYears,
    taxId: taxDigits || undefined,
  });
}

export async function saveServiceEngagement(data: FormData) {
  const actor = await requireProfile();
  const store = getStore();
  const requestedProfile = String(data.get("profileId") ?? "");
  const profile = actor.role === "staff" && requestedProfile ? await store.getProfile(requestedProfile) : actor;
  if (!profile || profile.role !== "client") throw new Error("Choose a client.");
  if (actor.role === "client" && profile.id !== actor.id) throw new Error("Choose a client.");
  await saveServiceContact(actor, profile, data);
  const returnId = String(data.get("returnId") ?? "");
  const services = selectedServices(data);
  if (services.length === 0) throw new Error("Choose at least one service.");
  if (services.includes("payroll")) {
    const forms = Number(data.get("payrollForms"));
    if (!Number.isInteger(forms) || forms < 1) throw new Error("Enter how many W-2 and 1099 forms payroll filing includes.");
  }
  const choices = choicesFromForm(data, emptyServiceChoices());
  const owned = (await store.listTeamReturns(profile.id)).filter((item) => item.profileId === profile.id && !item.archivedAt);
  const current = returnId ? owned.find((item) => item.id === returnId) : null;
  if (returnId && !current) throw new Error("That engagement was not found.");
  if (current) {
    const chosenType = String(data.get("filingType") ?? "");
    const filingTypeId = services.includes("tax_return") ? chosenType || current.filingTypeId || current.taxpayerType : current.filingTypeId || current.taxpayerType;
    const taxpayerType = services.includes("tax_return") ? returnTaxpayerType(filingTypeId) : current.taxpayerType;
    const saved = await store.updateWorkflow(current.id, {
      ...current,
      taxpayerType,
      filingTypeId: filingTypeId || taxpayerType,
      services,
      desk: { ...current.desk, serviceChoices: choices, serviceSavedAt: new Date().toISOString(), serviceWork: mergeServiceWork(services, choices, current.desk.serviceWork) },
    });
    if (!saved) throw new Error("This engagement changed. Refresh and try again.");
    await draftEngagementInvoice(current.id);
    revalidateReturn(profile.id, current.id);
    if (actor.role === "staff") redirect(`/returns/${profile.id}/${current.id}`);
    redirect(`/portal/documents?return=${current.id}`);
  }
  const entity = String(data.get("entity") ?? "").trim();
  const year = Number(data.get("year"));
  const who = String(data.get("who") ?? "");
  if (!entity || entity.length > 150) throw new Error("Enter who this work is for.");
  if (!Number.isInteger(year) || year < 1900 || year > 9999) throw new Error("Enter a four-digit year.");
  if (who !== "person" && who !== "business" && who !== "organization") throw new Error("Choose a person, a business, or an organization.");
  const filingTypeId = services.includes("tax_return") ? String(data.get("filingType") ?? "") : "";
  if (services.includes("tax_return") && !filingTypeId) throw new Error("Choose the return type.");
  const taxpayerType = services.includes("tax_return")
    ? returnTaxpayerType(filingTypeId)
    : who === "organization" ? "nonprofit" : who === "business" ? "business" : "individual";
  const typeId = filingTypeId || taxpayerType;
  const match = owned.find((item) => item.taxYear === year && item.entity.toLowerCase() === entity.toLowerCase() && (item.filingTypeId || item.taxpayerType) === typeId);
  if (match) {
    const merged = serviceLines.filter((line) => match.services.includes(line) || services.includes(line));
    const nextServices = merged.length > 0 ? merged : services;
    const saved = await store.updateWorkflow(match.id, {
      ...match,
      services: nextServices,
      desk: { ...match.desk, serviceChoices: choices, serviceSavedAt: new Date().toISOString(), serviceWork: mergeServiceWork(nextServices, choices, match.desk.serviceWork) },
    });
    if (!saved) throw new Error("This engagement changed. Refresh and try again.");
    await draftEngagementInvoice(match.id);
    revalidateReturn(profile.id, match.id);
    if (actor.role === "staff") redirect(`/returns/${profile.id}/${match.id}`);
    redirect(`/portal/documents?return=${match.id}`);
  }
  await store.createReturn({
    profileId: profile.id,
    taxYear: year,
    entity,
    taxpayerType,
    filingTypeId: typeId,
    source: actor.role === "client" ? "inquiry" : "inquiry",
    services,
  });
  const opened = (await store.listTeamReturns(profile.id)).find((item) => item.profileId === profile.id && item.taxYear === year && item.entity.toLowerCase() === entity.toLowerCase() && (item.filingTypeId || item.taxpayerType) === typeId);
  if (!opened) throw new Error("The engagement could not be opened.");
  await store.updateWorkflow(opened.id, {
    ...opened,
    services,
    desk: { ...opened.desk, serviceChoices: choices, serviceSavedAt: new Date().toISOString(), serviceWork: mergeServiceWork(services, choices, opened.desk.serviceWork), intakeAnswered: services.includes("tax_return") ? opened.desk.intakeAnswered : true },
  });
  await draftEngagementInvoice(opened.id);
  await syncReturn(opened.id);
  revalidatePath("/returns");
  revalidatePath("/portal");
  revalidatePath("/portal/documents");
  revalidatePath(`/contacts/${profile.id}`);
  if (actor.role === "staff") redirect(`/returns/${profile.id}/${opened.id}`);
  redirect(`/portal/documents?return=${opened.id}`);
}

export async function createLead(data: FormData) {
  await requireProfile("staff");
  const email = String(data.get("email") ?? "").trim().toLowerCase();
  const name = String(data.get("name") ?? "").trim();
  const source = String(data.get("source") ?? "");
  const entity = String(data.get("entity") ?? "").trim();
  const taxpayerType = String(data.get("type") ?? "");
  const taxYear = Number(data.get("year"));
  if (!name || !email.includes("@") || !isLeadSource(source) || !isTaxpayerType(taxpayerType) || !entity || entity.length > 150) {
    throw new Error("Enter the name, email, source, taxpayer, and return.");
  }
  if (!Number.isInteger(taxYear) || taxYear < 1900 || taxYear > 9999) throw new Error("Enter a four-digit tax year.");
  const store = getStore();
  const client = await store.createClient({ email, name });
  await syncClient(client.id);
  if (client.role !== "client") throw new Error("That email belongs to a teammate.");
  const existing = (await store.listReturns(client.id)).find((item) => item.taxYear === taxYear && item.taxpayerType === taxpayerType && item.entity.toLowerCase() === entity.toLowerCase());
  if (existing) throw new Error("That return is already on file. If it was closed, reopen it from the Returns list.");
  await store.createReturn({ profileId: client.id, taxYear, entity, taxpayerType, source, services: [] });
  const opened = (await store.listTeamReturns(client.id)).find((row) => row.profileId === client.id && row.taxYear === taxYear && row.entity.toLowerCase() === entity.toLowerCase() && row.taxpayerType === taxpayerType);
  if (opened) {
    await runEnteredStage(opened.id);
    await syncReturn(opened.id);
  }
  revalidatePath("/contacts");
  revalidatePath("/returns");
  redirect("/returns?stage=lead");
}

export async function openNextYear(profileId: string, returnId: string) {
  await requireProfile("staff");
  const store = getStore();
  const current = await store.getReturn(returnId).then((row) => (row && row.profileId === profileId ? row : null));
  if (!current) throw new Error("Return not found.");
  if (current.stage !== "renewal") throw new Error("Move the file to year-round services before opening next year.");
  const taxYear = current.taxYear + 1;
  if (taxYear > 9999) throw new Error("Next year is out of range.");
  const existing = (await store.listReturns(profileId)).find((item) => item.taxYear === taxYear && item.taxpayerType === current.taxpayerType && item.entity.toLowerCase() === current.entity.toLowerCase());
  if (existing) throw new Error("Next year is already on file. If it was closed, reopen it from the Returns list.");
  await store.createReturn({
    profileId,
    taxYear,
    entity: current.entity,
    taxpayerType: current.taxpayerType,
    source: "returning",
    services: current.services,
  });
  const opened = (await store.listTeamReturns(profileId)).find((item) => item.profileId === profileId && item.taxYear === taxYear && item.taxpayerType === current.taxpayerType && item.entity.toLowerCase() === current.entity.toLowerCase());
  if (opened) {
    await store.updateWorkflow(opened.id, {
      ...opened,
      services: current.services,
      desk: { ...opened.desk, serviceChoices: current.desk.serviceChoices, serviceSavedAt: current.desk.serviceSavedAt, serviceWork: mergeServiceWork(current.services, current.desk.serviceChoices, current.desk.serviceWork, true) },
    });
    await runEnteredStage(opened.id);
    await syncReturn(opened.id);
    await draftEngagementInvoice(opened.id);
  }
  await syncClient(profileId);
  const returning = await store.getProfile(profileId);
  if (returning?.email) await deliverInvite(returning.email, "client");
  revalidatePath("/returns");
  revalidatePath(`/contacts/${profileId}`);
  redirect("/returns?stage=lead");
}

export async function recordIntakeReview(profileId: string, returnId: string, data: FormData) {
  const staff = await requireProfile("staff");
  const store = getStore();
  const item = (await store.listReturns(profileId)).find(row => row.id === returnId);
  if (!item) throw new Error("Return not found.");
  const action = String(data.get("action"));
  const detail = String(data.get("detail") ?? "").trim();
  const reference = String(data.get("file") ?? "");
  const prefix = `${item.entity} · ${item.taxYear}`;
  let documentId: string | undefined;
  let signatureId: string | undefined;
  let body: string;
  if (detail.length > 1000) throw new Error("Use 1,000 characters or fewer.");
  if (action === "accept") {
    const [documents, signatures] = await Promise.all([store.listDocuments(profileId), store.listSignatures(profileId)]);
    const document = documents.find(row => row.id === reference);
    const signature = signatures.find(row => row.id === reference);
    if (!document && !signature) throw new Error("Choose a file on this client's account.");
    const area = document ? "documents" : "signedForms";
    if (!canView(staff, area)) throw new Error(lockedMessage(area));
    documentId = document?.id;
    signatureId = signature?.id;
    body = `Reviewed for ${prefix}: ${document?.filename ?? signature?.kind + " signed PDF"}.`;
  } else if ((action === "request" || action === "note") && detail) {
    body = `${prefix} — ${action === "request" ? "Requested from client" : "Team note"}: ${detail}`;
  } else {
    throw new Error("Enter the request or note.");
  }
  const block = String(data.get("block") ?? "");
  if (action === "request" && !isRequestBlock(block)) throw new Error("Choose whether this request blocks starting, filing, or neither.");
  await store.addMessage({profileId, returnId, documentId, signatureId, requestState: action === "request" ? "open" : undefined, requestBlock: action === "request" && isRequestBlock(block) ? block : undefined, authorId: staff.id,
    authorRole: "staff", kind: action === "request" ? "message" : "note", body});
  if (action === "request") {
    await syncRequestStage(profileId, returnId);
    await emailClient({ profileId, template: "requested", key: `${returnId}:${hourKey()}` });
  }
  await runDocumentsReady(profileId, returnId);
  await syncReturn(returnId);
  revalidateReturn(profileId, returnId);
}

export async function advanceRequest(profileId: string, previousId: string, form: FormData) {
  const actor = await requireProfile();
  if (actor.role === "client" && actor.id !== profileId) throw new Error("Request unavailable.");
  const store = getStore();
  const messages = await store.listMessages(profileId);
  const previous = messages.find(row => row.id === previousId);
  if (!previous?.returnId || !previous.requestState || messages.some(row => row.previousId === previousId)) {
    throw new Error("This request changed. Refresh to see the latest status.");
  }
  const decision = String(form.get("decision"));
  let state: RequestState;
  let body: string;
  let reason = "";
  let documentId = previous.documentId ?? undefined;
  const root = requestRoot(messages, previousId);
  if (actor.role === "client" && (previous.requestState === "open" || previous.requestState === "replacement")) {
    if (decision === "unavailable") {
      const reason = String(form.get("reason") ?? "").trim();
      if (!reason || reason.length > 1000) throw new Error("Say whether it was not issued, or when you can send it.");
      state = "unavailable";
      body = `Unavailable: ${reason}`;
    } else {
      const files = await readUploads(form, "file", actor.id);
      if (files.length === 0) throw new Error("Choose a file up to 15 MB.");
      const requestedKind = String(form.get("kind") ?? "");
      const kind = isDocumentKind(requestedKind) ? requestedKind : "other";
      const names: string[] = [];
      for (const file of files) {
        const doc = await store.addDocument({
          profileId,
          returnId: previous.returnId,
          kind,
          filename: file.name,
          contentType: file.contentType,
          bytes: file.bytes,
        });
        await syncDocument(doc.id);
        documentId = doc.id;
        names.push(doc.filename);
      }
      await notifyClientActivity({ clientId: profileId, returnId: previous.returnId, activity: "uploaded" });
      body = `Uploaded ${names.join(", ")} for review.`;
      state = "responded";
    }
  } else if (actor.role === "staff" && (previous.requestState === "responded" || previous.requestState === "unavailable") && (decision === "accepted" || decision === "replacement" || decision === "waived")) {
    if (!canView(actor, "documents")) throw new Error(lockedMessage("documents"));
    state = decision;
    reason = String(form.get("reason") ?? "").trim();
    if (decision !== "accepted" && (!reason || reason.length > 1000)) throw new Error("Explain the reason for the client.");
    body = decision === "accepted" ? "Document accepted." : decision === "waived" ? `Waived: ${reason}` : `Replacement requested: ${reason}`;
  } else throw new Error("This action is unavailable.");
  await store.addMessage({profileId, previousId, returnId:previous.returnId, documentId, requestBlock: root?.requestBlock ?? undefined,
    requestState:state, authorId:actor.id, authorRole:actor.role, kind:"event", body});
  if (state === "replacement" && actor.role === "staff") {
    const client = await store.getProfile(profileId);
    if (client?.role === "client" && client.email) {
      const variables = {
        client_name: client.name || client.email,
        firm_name: firm.name,
        portal_link: `${siteUrl}/portal`,
        reason,
      };
      const mail = await renderFirmEmail("correction", variables);
      const result = await sendFirmEmail({ to: client.email, subject: mail.subject, text: mail.body, templateId: "correction", variables });
      if (result.error) {
        await store.addMessage({
          profileId,
          returnId: previous.returnId,
          authorId: actor.id,
          authorRole: "staff",
          kind: "note",
          body: "Client email for the correction request could not be sent.",
        });
      }
    }
  }
  await syncRequestStage(profileId, previous.returnId);
  await runDocumentsReady(profileId, previous.returnId);
  await syncReturn(previous.returnId);
  revalidateReturn(profileId, previous.returnId);
}

export async function remindRequest(profileId: string, latestId: string) {
  const actor = await requireProfile("staff");
  const store = getStore();
  const [client,messages] = await Promise.all([store.getProfile(profileId),store.listMessages(profileId)]);
  const latest = messages.find(row => row.id === latestId);
  if (client?.role !== "client" || !latest?.returnId || !["open","replacement"].includes(latest.requestState ?? "") ||
      messages.some(row => row.previousId === latestId)) throw new Error("Refresh the request status before sending.");
  const variables = {
    client_name: client.name || client.email,
    firm_name: firm.name,
    portal_link: `${siteUrl}/portal`,
    item: latest.body,
  };
  const mail = await renderFirmEmail("reminder", variables);
  const result = await sendFirmEmail({
    to: client.email,
    subject: mail.subject,
    text: mail.body,
    templateId: "reminder",
    variables,
    idempotencyKey: `request-${latestId}-${new Date().toISOString().slice(0, 10)}`,
  });
  if (result.error) throw new Error(result.error === "Connect Resend under Integrations." ? result.error : "Reminder delivery could not be confirmed.");
  await store.addMessage({profileId,returnId:latest.returnId,authorId:actor.id,authorRole:"staff",kind:"note",body:"Email reminder submitted for the outstanding document request."});
  revalidateReturn(profileId, latest.returnId);
}

export async function saveFiling(profileId: string, returnId: string, form: FormData) {
  const staff = await requireProfile("staff");
  const jurisdiction = String(form.get("jurisdiction"));
  const status = String(form.get("status"));
  const note = String(form.get("note") ?? "").trim();
  const region = String(form.get("region") ?? "");
  const rejectionCode = String(form.get("rejectionCode") ?? "").trim().slice(0, 40);
  const rejectionOwnerRaw = String(form.get("rejectionOwner") ?? "");
  if (!isFilingJurisdiction(jurisdiction) || !isFilingStatus(status) || note.length > 1000) throw new Error("Check the filing jurisdiction and status.");
  if (status === "rejected" && (!rejectionCode || !isRejectionOwner(rejectionOwnerRaw))) {
    throw new Error("Enter the rejection code and whether the firm or the client has to fix it.");
  }
  if (jurisdiction === "state" && !/^[A-Za-z]{2}$/.test(region.trim())) throw new Error("Enter the two-letter state.");
  const store = getStore();
  const item = await store.getReturn(returnId).then((row) => (row && row.profileId === profileId ? row : null));
  if (!item) throw new Error("Return not found.");
  const regionKey = jurisdiction === "state" ? region.trim().toUpperCase() : "";
  const prior = (await store.listFilings(returnId)).find((row) => row.jurisdiction === jurisdiction && row.region.toUpperCase() === regionKey);
  const saved = await store.saveFiling({
    returnId,
    jurisdiction,
    region,
    status,
    note,
    rejectionCode: status === "rejected" ? rejectionCode : "",
    rejectionOwner: status === "rejected" && isRejectionOwner(rejectionOwnerRaw) ? rejectionOwnerRaw : "",
  });
  if (!prior || prior.status !== saved.status || prior.note !== saved.note) {
    const detail = saved.note ? ` ${saved.note}` : "";
    await store.addMessage({
      profileId,
      returnId,
      authorId: staff.id,
      authorRole: "staff",
      kind: "note",
      body: `Recorded ${filingPlace(saved)} as ${filingStatusLabel(saved.status)}.${detail} The firm entered this status. It is not an IRS e-file receipt.`,
    });
  }
  if (status === "signature") await ensureAuthorizations(profileId, returnId, item.returnVersion, staff.id);
  const messages = await store.listMessages(profileId);
  const derived = deriveStage(item, requestThreads(messages.filter((row) => row.returnId === returnId)));
  const nextAction = derived.waitingOn || derived.nextAction.startsWith("Review:") || derived.nextAction.startsWith("Still waiting:")
    ? derived.nextAction
    : item.stage === "filing"
      ? filingPrompt(saved)
      : item.nextAction;
  let desk = item.desk;
  if (saved.status === "rejected") {
    const title = `Correct the rejected ${filingPlace(saved)} return`;
    if (!desk.issues.some((issue) => issue.status === "open" && issue.title === title)) {
      desk = {
        ...desk,
        issues: [...desk.issues, {
          id: randomUUID(),
          area: "preparation",
          title,
          detail: saved.rejectionOwner === "client"
            ? `Rejection ${saved.rejectionCode}. Ask the client for the missing information, then retransmit.`
            : `Rejection ${saved.rejectionCode}. Fix it in tax software and retransmit. ${saved.note}`.trim(),
          priority: "high",
          assigneeId: item.owner,
          blocking: true,
          status: "open",
          checkKey: null,
          createdAt: new Date().toISOString(),
          resolvedAt: null,
        }],
      };
    }
    if (saved.rejectionOwner === "client" && (prior?.rejectionOwner !== "client" || prior.rejectionCode !== saved.rejectionCode)) {
      await store.addMessage({
        profileId,
        returnId,
        authorId: staff.id,
        authorRole: "staff",
        kind: "message",
        body: `The ${filingPlace(saved)} return was rejected (${saved.rejectionCode}). We need a correction from you before it can be sent again.`,
      });
    }
  }
  await store.updateWorkflow(returnId, { ...item, waitingOn: derived.waitingOn, nextAction, desk });
  if (saved.status === "accepted") await runFilingAccepted(returnId);
  const filingMail = { year: String(item.taxYear), place: filingPlace(saved) };
  const filingKey = `${returnId}:${saved.jurisdiction}:${regionKey}:${saved.status}:${saved.rejectionCode}`;
  if (saved.status === "accepted" && prior?.status !== "accepted") {
    await emailClient({ profileId, template: "filing_accepted", key: filingKey, variables: filingMail });
  }
  if (saved.status === "rejected" && saved.rejectionOwner === "client" && (prior?.rejectionOwner !== "client" || prior.rejectionCode !== saved.rejectionCode)) {
    await emailClient({ profileId, template: "filing_rejected", key: filingKey, variables: filingMail });
  }
  await syncReturn(returnId);
  revalidateReturn(profileId, returnId);
}

export async function deliverFinalReturn(profileId: string, returnId: string, formData: FormData) {
  const staff = await requireProfile("staff");
  const file = await readUpload(formData, "file", staff.id);
  if (!file) throw new Error("Choose the finished return.");
  if (file.contentType !== "application/pdf") throw new Error("Upload the finished return as a PDF.");
  const store = getStore();
  const item = await store.getReturn(returnId).then((row) => (row && row.profileId === profileId ? row : null));
  if (!item) throw new Error("Return not found.");
  const document = await store.addDocument({
    profileId,
    returnId,
    kind: "other",
    filename: file.name,
    contentType: file.contentType,
    bytes: file.bytes,
  });
  await syncDocument(document.id);
  await store.addMessage({
    profileId,
    returnId,
    documentId: document.id,
    authorId: staff.id,
    authorRole: "staff",
    kind: "message",
    body: returnDeliveryMessage,
  });
  await ensureAuthorizations(profileId, returnId, item.returnVersion, staff.id);
  await emailClient({ profileId, template: "sign_ready", key: `${returnId}:v${item.returnVersion}`, variables: { year: String(item.taxYear) } });
  const fresh = await store.getReturn(returnId);
  if (fresh) {
    await store.updateWorkflow(returnId, {
      ...fresh,
      nextAction: "Client is reviewing the finished return",
    });
  }
  await syncReturn(returnId);
  revalidateReturn(profileId, returnId);
}

export async function requestSignatures(profileId: string, returnId: string) {
  const staff = await requireProfile("staff");
  const store = getStore();
  const item = await store.getReturn(returnId).then((row) => (row && row.profileId === profileId ? row : null));
  if (!item) throw new Error("Return not found.");
  await ensureAuthorizations(profileId, returnId, item.returnVersion, staff.id);
  await store.addMessage({ profileId, returnId, authorId: staff.id, authorRole: "staff", kind: "event", body: `Asked for Form 8879 on version ${item.returnVersion}.` });
  await emailClient({ profileId, template: "sign_ready", key: `${returnId}:v${item.returnVersion}`, variables: { year: String(item.taxYear) } });
  const fresh = await store.getReturn(returnId);
  if (fresh) {
    const messages = await store.listMessages(profileId);
    const derived = deriveStage(fresh, requestThreads(messages.filter((row) => row.returnId === returnId)));
    await store.updateWorkflow(returnId, {
      ...fresh,
      waitingOn: derived.waitingOn,
      nextAction: derived.waitingOn ? derived.nextAction : "Collect Form 8879 before e-file",
    });
  }
  revalidateReturn(profileId, returnId);
}

export async function reviseReturn(profileId: string, returnId: string) {
  const staff = await requireProfile("staff");
  const store = getStore();
  const item = await store.getReturn(returnId).then((row) => (row && row.profileId === profileId ? row : null));
  if (!item) throw new Error("Return not found.");
  const version = await store.bumpReturnVersion(returnId);
  if (!version) throw new Error("This return changed. Refresh and try again.");
  await ensureAuthorizations(profileId, returnId, version, staff.id);
  await store.addMessage({ profileId, returnId, authorId: staff.id, authorRole: "staff", kind: "event", body: `Return version ${version}. Form 8879 must be signed again.` });
  await emailClient({ profileId, template: "sign_ready", key: `${returnId}:v${version}`, variables: { year: String(item.taxYear) } });
  const fresh = await store.getReturn(returnId);
  if (fresh) {
    const messages = await store.listMessages(profileId);
    const derived = deriveStage(fresh, requestThreads(messages.filter((row) => row.returnId === returnId)));
    await store.updateWorkflow(returnId, {
      ...fresh,
      waitingOn: derived.waitingOn,
      nextAction: derived.waitingOn ? derived.nextAction : "Collect Form 8879 before e-file",
    });
  }
  revalidateReturn(profileId, returnId);
}

export async function attestEfile(returnId: string, form: FormData): Promise<{ error: string } | void> {
  const profile = await requireProfile("client");
  const typed = String(form.get("name") ?? "").trim();
  if (form.get("signer") !== "taxpayer" || form.get("confirm") !== "yes") return { error: "Confirm the authorization." };
  const store = getStore();
  const [fresh, item, rows] = await Promise.all([store.getProfile(profile.id), store.getReturn(returnId), store.listAuthorizations(returnId)]);
  if (!fresh || !item || item.profileId !== profile.id) return { error: "Return not found." };
  const expected = fresh.name;
  const signature = form.get("signature");
  const png = signature instanceof File && signature.size > 0 && signature.size <= 2 * 1024 * 1024 ? Buffer.from(await signature.arrayBuffer()) : null;
  const ink = png && isPng(png) ? png : null;
  if (typed && (!expected.trim() || !sameName(typed, expected))) return { error: "Type the name on this return." };
  if (!ink && (!expected.trim() || !sameName(typed, expected))) return { error: "Sign the return." };
  const current = rows.find((row) => row.signer === "taxpayer" && row.returnVersion === item.returnVersion && row.status === "needed");
  if (!current) return { error: "This version does not need that signature." };
  const headerList = await headers();
  const signedAt = new Date();
  const where = `${headerList.get("x-forwarded-for") ?? "local"}. ${(headerList.get("user-agent") ?? "unknown").slice(0, 180)}`;
  const attested = `${typed ? `Attested ${typed}. ` : ""}Signed in the portal. ${where}`;
  const record = await buildEfileRecord({
    signer: "taxpayer",
    signerName: fresh.name,
    taxpayerName: fresh.name,
    taxYear: item.taxYear,
    entity: item.entity,
    returnVersion: item.returnVersion,
    signed: { at: signedAt, typedName: typed, signaturePng: ink, evidence: attested },
  });
  const saved = await store.addDocument({
    profileId: profile.id,
    returnId,
    kind: "other",
    filename: efileRecordName({ signer: "taxpayer", taxYear: item.taxYear, returnVersion: item.returnVersion }),
    contentType: "application/pdf",
    bytes: Buffer.from(record),
  });
  try {
    await syncDocument(saved.id);
  } catch (error) {
    reportError("Drive copy of the 8879 record failed", error);
  }
  await store.saveAuthorization({
    returnId, signer: "taxpayer", returnVersion: item.returnVersion, method: "attested", status: "signed", signedAt: signedAt.toISOString(),
    evidence: `${attested} Record ${saved.id}.`,
  });
  await store.addMessage({
    profileId: profile.id, returnId, authorId: profile.id, authorRole: "client", kind: "event",
    body: "Authorized e-file for this return version.",
  });
  await notifyClientActivity({ clientId: profile.id, returnId, activity: "signed", what: "Form 8879" });
  await runEfileSigned(returnId);
  revalidateReturn(profile.id, returnId);
  redirect("/portal");
}

export async function recordManualEfile(profileId: string, returnId: string, form: FormData) {
  const staff = await requireProfile("staff");
  const signer = String(form.get("signer"));
  const note = String(form.get("note") ?? "").trim();
  if (!isEfileSigner(signer) || !note || note.length > 1000) throw new Error("Say how the paper signature was received.");
  const store = getStore();
  const item = await store.getReturn(returnId).then((row) => (row && row.profileId === profileId ? row : null));
  if (!item) throw new Error("Return not found.");
  const current = (await store.listAuthorizations(returnId)).find((row) => row.signer === signer && row.returnVersion === item.returnVersion && row.status === "needed");
  if (!current) throw new Error("Ask for Form 8879 on this version first.");
  await store.saveAuthorization({
    returnId, signer, returnVersion: item.returnVersion, method: "manual", status: "signed", signedAt: new Date().toISOString(),
    evidence: `Paper signature recorded by staff. ${note}`,
  });
  await store.addMessage({ profileId, returnId, authorId: staff.id, authorRole: "staff", kind: "event", body: `Recorded a paper Form 8879 for the ${signer} on version ${item.returnVersion}.` });
  await runEfileSigned(returnId);
  revalidateReturn(profileId, returnId);
}
