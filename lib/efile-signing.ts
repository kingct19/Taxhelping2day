import "server-only";

import { runEfileSigned } from "@/lib/automation-run";
import { notifyClientActivity } from "@/lib/notifications";
import { signingApi } from "@/lib/docuseal";
import { buildEfileRecord, efileRecordName } from "@/lib/efile-pdf";
import { syncDocument } from "@/lib/integrations/sync";
import { reportError } from "@/lib/monitoring";
import { fileTransferTimeoutMs, providerFetch } from "@/lib/provider-fetch";
import { getStore } from "@/lib/store";
import type { EfileAuthorization } from "@/lib/types";

const externalPrefix = "efile:";

type CreatedSubmission = { id?: number; submitters?: { email?: string; external_id?: string }[] };

type EfileSubmission = {
  id: number;
  status: string;
  submitters: { email: string; external_id?: string; completed_at?: string | null }[];
  documents: { name: string; url: string }[];
};

function externalId(row: Pick<EfileAuthorization, "returnId" | "signer" | "returnVersion">) {
  return `${externalPrefix}${row.returnId}:${row.signer}:${row.returnVersion}`;
}

export function isEfileExternalId(value: string | undefined): value is string {
  return typeof value === "string" && value.startsWith(externalPrefix);
}

function parseExternalId(value: string) {
  const match = /^efile:([0-9a-f-]{36}):(spouse):(\d+)$/i.exec(value);
  return match ? { returnId: match[1], signer: match[2] as "spouse", returnVersion: Number(match[3]) } : null;
}

function validEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function spouseSubmissionId(row: Pick<EfileAuthorization, "evidence">): number | null {
  const match = /DocuSeal submission (\d+)/.exec(row.evidence);
  return match ? Number(match[1]) : null;
}

/** Emails the spouse a signing link for the current version. Returns a problem for staff, or null. */
export async function sendSpouseEfile(profileId: string, returnId: string): Promise<string | null> {
  if (!process.env.DOCUSEAL_API_KEY) return "Connect DocuSeal to email the spouse a signing link, or record a paper signature.";
  const store = getStore();
  const [profile, item, rows] = await Promise.all([store.getProfile(profileId), store.getReturn(returnId), store.listAuthorizations(returnId)]);
  if (!profile || !item || item.profileId !== profileId) return "Return not found.";
  const row = rows.find((entry) => entry.signer === "spouse" && entry.returnVersion === item.returnVersion && entry.status === "needed");
  if (!row) return null;
  const email = profile.intake?.spouseEmail.trim().toLowerCase() ?? "";
  if (!validEmail(email)) return "Add the spouse's email on the data form, then send the spouse's link.";
  if (email === profile.email.toLowerCase()) return "The spouse needs their own email address to sign.";
  const pdf = await buildEfileRecord({
    signer: "spouse",
    signerName: profile.spouseName,
    taxpayerName: profile.name,
    taxYear: item.taxYear,
    entity: item.entity,
    returnVersion: item.returnVersion,
  });
  const created = (await signingApi("/submissions/pdf", {
    name: `Form 8879 authorization, ${item.taxYear}`,
    send_email: true,
    documents: [{ name: efileRecordName({ signer: "spouse", taxYear: item.taxYear, returnVersion: item.returnVersion }), file: Buffer.from(pdf).toString("base64") }],
    submitters: [{ role: "Spouse", name: profile.spouseName, email, external_id: externalId(row) }],
  })) as CreatedSubmission;
  if (typeof created.id !== "number" || !Number.isSafeInteger(created.id)) return "DocuSeal did not confirm the spouse's link.";
  await store.saveAuthorization({ ...row, evidence: `DocuSeal submission ${created.id} sent to ${email}.` });
  return null;
}

export async function syncSpouseEfile(submission: EfileSubmission, key: string) {
  const parsed = parseExternalId(key);
  if (!parsed || submission.status !== "completed") return;
  const store = getStore();
  const [item, rows] = await Promise.all([store.getReturn(parsed.returnId), store.listAuthorizations(parsed.returnId)]);
  if (!item) return;
  const row = rows.find((entry) => entry.signer === parsed.signer && entry.returnVersion === parsed.returnVersion);
  if (!row || row.status !== "needed" || spouseSubmissionId(row) !== submission.id) return;
  const sentTo = /sent to (\S+)\.$/.exec(row.evidence)?.[1] ?? "";
  const person = submission.submitters.find((entry) => entry.external_id === key && entry.email.toLowerCase() === sentTo);
  if (!person) return;
  const source = submission.documents[0];
  if (!source) throw new Error("Signed 8879 is not yet available.");
  const url = new URL(source.url);
  if (url.protocol !== "https:" || !(url.hostname === "docuseal.com" || url.hostname.endsWith(".docuseal.com"))) throw new Error("Unexpected signing file host.");
  const response = await providerFetch(url, { cache: "no-store" }, fileTransferTimeoutMs);
  if (!response.ok) throw new Error("Signed 8879 unavailable.");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.subarray(0, 5).toString() !== "%PDF-") throw new Error("Expected a PDF.");
  const saved = await store.addDocument({
    profileId: item.profileId,
    returnId: item.id,
    kind: "other",
    filename: efileRecordName({ signer: "spouse", taxYear: item.taxYear, returnVersion: row.returnVersion }),
    contentType: "application/pdf",
    bytes,
  });
  try {
    await syncDocument(saved.id);
  } catch (error) {
    reportError("Drive copy of the spouse's 8879 failed", error);
  }
  await store.saveAuthorization({
    ...row,
    method: "docuseal",
    status: "signed",
    signedAt: person.completed_at ?? new Date().toISOString(),
    evidence: `Signed through DocuSeal by ${sentTo}. Submission ${submission.id}. Record ${saved.id}.`,
  });
  await store.addMessage({
    profileId: item.profileId,
    returnId: item.id,
    authorId: item.profileId,
    authorRole: "client",
    kind: "event",
    body: "Spouse authorized e-file for this return version.",
  });
  await notifyClientActivity({ clientId: item.profileId, returnId: item.id, activity: "signed", what: "Form 8879 for the spouse" });
  await runEfileSigned(item.id);
}
