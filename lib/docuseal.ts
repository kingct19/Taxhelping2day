import "server-only";
import { createClient } from "@supabase/supabase-js";
import { runDocumentsReady } from "@/lib/automation-run";
import { draftEngagementInvoice, syncSignature } from "@/lib/integrations/sync";
import { bothPartyDocuments } from "@/lib/practice-smartdocs";
import { localPacketDb } from "@/lib/signing-local";
import { getStore } from "@/lib/store";

export function packetDb() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (url && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  }
  if (process.env.NODE_ENV === "production") return null;
  return localPacketDb() as unknown as NonNullable<ReturnType<typeof createClient>>;
}

export function signingConfigured() {
  return Boolean(process.env.DOCUSEAL_API_KEY && Number(process.env.DOCUSEAL_ENGAGEMENT_TEMPLATE_ID) > 0 &&
    process.env.DOCUSEAL_SIGNER_ROLE && process.env.DOCUSEAL_WEBHOOK_SECRET && packetDb());
}

type TemplatePage = {
  data?: { id?: number; documents?: { preview_image_url?: string }[] }[];
  pagination?: { next?: number };
};

function docusealPreview(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && (parsed.hostname === "docuseal.com" || parsed.hostname.endsWith(".docuseal.com"));
  } catch {
    return false;
  }
}

export async function templatePreviewUrls(): Promise<Map<number, string>> {
  const previews = new Map<number, string>();
  if (!process.env.DOCUSEAL_API_KEY) return previews;
  for (const archived of [false, true]) {
    let after = 0;
    for (let page = 0; page < 10; page += 1) {
      const query = new URLSearchParams({ limit: "100" });
      if (archived) query.set("archived", "true");
      if (after) query.set("after", String(after));
      let body: TemplatePage;
      try {
        body = await signingApi(`/templates?${query}`);
      } catch {
        break;
      }
      const rows = body.data ?? [];
      for (const row of rows) {
        const src = row.documents?.find((document) => document.preview_image_url && docusealPreview(document.preview_image_url))?.preview_image_url;
        if (row.id && src) previews.set(row.id, src);
      }
      const next = body.pagination?.next;
      if (!next || rows.length < 100 || next === after) break;
      after = next;
    }
  }
  return previews;
}

export async function signingApi(path: string, body?: unknown) {
  const response = await fetch("https://api.docuseal.com" + path, {
    method: body ? "POST" : "GET", cache:"no-store", redirect:"error",
    headers:{"X-Auth-Token":process.env.DOCUSEAL_API_KEY!, "Content-Type":"application/json"},
    body:body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error("DocuSeal did not confirm the request.");
  return response.json();
}

type Submission = {
  id: number;
  status: string;
  submitters: {
    email: string;
    status: string;
    external_id?: string;
    sent_at?: string | null;
    opened_at?: string | null;
    completed_at?: string | null;
  }[];
  documents: { name: string; url: string }[];
  audit_log_url?: string;
};

function signerStates(submission: Submission) {
  return submission.submitters.map((person) => ({
    email: person.email,
    status: person.status,
    sent_at: person.sent_at ?? null,
    opened_at: person.opened_at ?? null,
    completed_at: person.completed_at ?? null,
  }));
}

export async function syncSubmission(submissionId: number) {
  const db = packetDb();
  if (!db) throw new Error("Signing storage unavailable.");
  const submission: Submission = await signingApi(`/submissions/${submissionId}`);
  const key = submission.submitters.find(person => person.external_id)?.external_id;
  if (submission.id !== submissionId || !key || !/^[0-9a-f-]{36}$/i.test(key)) return;
  const {data:packet,error} = await db.from("signing_packets").select("*").eq("id",key).maybeSingle();
  if (error) throw error;
  if (!packet || packet.status === "completed" || (packet.submission_id && packet.submission_id !== submissionId)) return;
  if (!submission.submitters.some(p => p.external_id === key && p.email.toLowerCase() === packet.recipient.toLowerCase())) return;
  const states = signerStates(submission);
  const templateId = Number(process.env.DOCUSEAL_ENGAGEMENT_TEMPLATE_ID);
  const marked = packet.template_ref
    ? await db.from("signing_templates").select("kind").eq("id", packet.template_ref).maybeSingle()
    : null;
  if (marked?.error) throw marked.error;
  const kind = marked?.data?.kind;
  const engagementLetter = kind === "engagement" || (templateId > 0 && Number(packet.template_id) === templateId);
  const paymentAuthorization = kind === "payment";
  const store = getStore();
  const taxReturn = engagementLetter || paymentAuthorization ? (await store.listTeamReturns()).find((item) => item.id === packet.return_id) : undefined;
  if (taxReturn && submission.submitters.some((person) => person.opened_at)) {
    const noted = (await store.listMessages(taxReturn.profileId)).some((message) => message.returnId === taxReturn.id && message.body === "Opened the engagement letter.");
    if (!noted) {
      await store.addMessage({
        profileId: taxReturn.profileId,
        returnId: taxReturn.id,
        authorId: taxReturn.profileId,
        authorRole: "client",
        kind: "event",
        body: "Opened the engagement letter.",
      });
    }
  }
  const files: {name:string;path:string}[] = [];
  if (submission.status === "completed") {
    if (!submission.documents?.length) throw new Error("Signed packet is not yet available.");
    const sources = [...submission.documents];
    if (submission.audit_log_url) sources.push({name:"Signature audit log",url:submission.audit_log_url});
    let engagementPdf: Buffer | null = null;
    for (const [i, source] of sources.entries()) {
      const url = new URL(source.url);
      if (url.protocol !== "https:" || !(url.hostname === "docuseal.com" || url.hostname.endsWith(".docuseal.com"))) throw new Error("Unexpected signing file host.");
      const pdf = await fetch(url, {cache:"no-store"});
      if (!pdf.ok) throw new Error("Signed file unavailable.");
      const bytes = Buffer.from(await pdf.arrayBuffer());
      if (bytes.subarray(0,5).toString() !== "%PDF-") throw new Error("Expected a PDF.");
      if (i === 0) engagementPdf = bytes;
      const path = `packets/${packet.id}/${i}.pdf`;
      const result = await db.storage.from("portal-files").upload(path, bytes, {contentType:"application/pdf",upsert:true});
      if (result.error) throw result.error;
      files.push({path,name:source.name});
    }
    if (engagementPdf && taxReturn && (engagementLetter || paymentAuthorization)) {
      const signatureKind = engagementLetter ? "engagement" : "bank";
      const signed = await store.listSignatures(taxReturn.profileId);
      if (!signed.some((item) => item.kind === signatureKind) || engagementLetter) {
        const saved = await store.addSignature({
          profileId: taxReturn.profileId,
          kind: signatureKind,
          ip: "docuseal",
          userAgent: "docuseal",
          bytes: engagementPdf,
        });
        await syncSignature(saved.id);
        if (engagementLetter) {
          const open = (await store.listTeamReturns()).filter((item) => item.profileId === taxReturn.profileId && !item.archivedAt);
          for (const item of open) {
            const services = item.services.length > 0 ? [...item.services] : ["tax_return" as const];
            await store.updateWorkflow(item.id, { ...item, desk: { ...item.desk, letterServices: services } });
          }
          await draftEngagementInvoice(taxReturn.id);
        }
        await store.addMessage({
          profileId: taxReturn.profileId,
          returnId: taxReturn.id,
          authorId: taxReturn.profileId,
          authorRole: "client",
          kind: "event",
          body: engagementLetter ? "Signed the engagement letter." : "Signed the payment authorization.",
        });
      }
      if (engagementLetter) await runDocumentsReady(taxReturn.profileId, taxReturn.id);
    }
  }
  const updated = await db.from("signing_packets").update({
    submission_id: submissionId,
    status: submission.status,
    files,
    signer_states: states,
  }).eq("id", key).neq("status", "completed");
  if (updated.error) throw updated.error;
}

export async function refreshOpenPackets(returnIds: string[]) {
  const ids = [...new Set(returnIds.filter((id) => id.length > 0))];
  if (ids.length === 0 || !process.env.DOCUSEAL_API_KEY) return;
  const db = packetDb();
  if (!db) return;
  const result = await db.from("signing_packets").select("submission_id,status").in("return_id", ids);
  if (result.error || !Array.isArray(result.data)) return;
  const seen = new Set<number>();
  for (const packet of result.data as { submission_id: number | null; status: string }[]) {
    const submissionId = Number(packet.submission_id);
    if (packet.status === "completed" || !Number.isSafeInteger(submissionId) || submissionId <= 0 || seen.has(submissionId)) continue;
    seen.add(submissionId);
    try {
      await syncSubmission(submissionId);
    } catch {
      // Keep the last status stored for this packet.
    }
  }
}

export async function ensurePracticeSmartdocs() {
  const db = packetDb();
  if (!db) return;
  const existing = await db.from("signing_templates").select("kind");
  if (existing.error) return;
  const kinds = new Set((existing.data ?? []).flatMap((row) => {
    const kind = (row as { kind?: string | null }).kind;
    return kind ? [kind] : [];
  }));
  for (const document of bothPartyDocuments) {
    if (kinds.has(document.kind)) continue;
    const inserted = await db.from("signing_templates").insert({
      name: document.name,
      kind: document.kind,
      signer_role: document.clientRole,
    }).select("id");
    if (!inserted.error) kinds.add(document.kind);
  }
}

export async function refreshProfileLetters(profileId: string) {
  const returns = await getStore().listTeamReturns();
  await refreshOpenPackets(returns.filter((item) => item.profileId === profileId).map((item) => item.id));
}
