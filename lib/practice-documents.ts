import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { packetDb } from "@/lib/docuseal";
import { bothPartyDocuments, type BothPartyKind } from "@/lib/practice-smartdocs";
import { providerFetch } from "@/lib/provider-fetch";

type Area = { x: number; y: number; w: number; h: number; page: number };
type PlacedField = {
  name: string;
  type: "text" | "signature" | "date" | "checkbox";
  role: string;
  required: boolean;
  areas: Area[];
};

const formsDir = path.join(process.cwd(), "assets/forms/firm");

function text(name: string, role: string, area: Area, required = false): PlacedField {
  return { name, type: "text", role, required, areas: [area] };
}

function signature(name: string, role: string, area: Area, required = true): PlacedField {
  return { name, type: "signature", role, required, areas: [area] };
}

function date(name: string, role: string, area: Area, required = true): PlacedField {
  return { name, type: "date", role, required, areas: [area] };
}

function check(name: string, role: string, area: Area): PlacedField {
  return { name, type: "checkbox", role, required: false, areas: [area] };
}

function taxEngagementFields(clientRole: string, firmRole: string): PlacedField[] {
  return [
    text("Name", clientRole, { page: 1, x: 0.1545, y: 0.1748, w: 0.5694, h: 0.028 }, true),
    text("City", clientRole, { page: 1, x: 0.2682, y: 0.198, w: 0.2298, h: 0.028 }),
    text("State", clientRole, { page: 1, x: 0.539, y: 0.198, w: 0.0998, h: 0.028 }),
    text("Zip", clientRole, { page: 1, x: 0.6908, y: 0.198, w: 0.07, h: 0.028 }),
    signature("Signature", clientRole, { page: 3, x: 0.1176, y: 0.47, w: 0.36, h: 0.05 }),
    date("Date", clientRole, { page: 3, x: 0.5092, y: 0.4836, w: 0.2082, h: 0.0364 }),
    text("Printed name", clientRole, { page: 3, x: 0.1176, y: 0.5608, w: 0.36, h: 0.0364 }, true),
    signature("Second signature", clientRole, { page: 3, x: 0.1188, y: 0.61, w: 0.36, h: 0.05 }, false),
    date("Second date", clientRole, { page: 3, x: 0.5104, y: 0.6224, w: 0.2214, h: 0.0364 }, false),
    text("Second printed name", clientRole, { page: 3, x: 0.1176, y: 0.6818, w: 0.36, h: 0.0364 }),
    signature("Signature", firmRole, { page: 3, x: 0.1176, y: 0.765, w: 0.36, h: 0.05 }),
    date("Date", firmRole, { page: 3, x: 0.5151, y: 0.7798, w: 0.2214, h: 0.0364 }),
  ];
}

function businessEngagementFields(clientRole: string, firmRole: string): PlacedField[] {
  return [
    text("Name", clientRole, { page: 1, x: 0.25, y: 0.175, w: 0.5, h: 0.028 }, true),
    signature("Signature", clientRole, { page: 3, x: 0.12, y: 0.495, w: 0.36, h: 0.045 }),
    date("Date", clientRole, { page: 3, x: 0.55, y: 0.5, w: 0.22, h: 0.035 }),
    text("Printed name", clientRole, { page: 3, x: 0.24, y: 0.56, w: 0.3, h: 0.03 }, true),
    signature("Second signature", clientRole, { page: 3, x: 0.12, y: 0.616, w: 0.36, h: 0.045 }, false),
    date("Second date", clientRole, { page: 3, x: 0.55, y: 0.621, w: 0.22, h: 0.035 }, false),
    text("Second printed name", clientRole, { page: 3, x: 0.24, y: 0.68, w: 0.3, h: 0.03 }),
    signature("Signature", firmRole, { page: 3, x: 0.12, y: 0.752, w: 0.36, h: 0.045 }),
    date("Date", firmRole, { page: 3, x: 0.55, y: 0.757, w: 0.22, h: 0.035 }),
  ];
}

function paymentFields(clientRole: string, firmRole: string): PlacedField[] {
  return [
    text("Name", clientRole, { page: 1, x: 0.0845, y: 0.0905, w: 0.2647, h: 0.028 }, true),
    text("Amount", firmRole, { page: 1, x: 0.0645, y: 0.1859, w: 0.2633, h: 0.028 }, true),
    text("Email", clientRole, { page: 1, x: 0.3653, y: 0.1859, w: 0.2631, h: 0.028 }),
    text("Service", firmRole, { page: 1, x: 0.6659, y: 0.1859, w: 0.2631, h: 0.028 }, true),
    check("Weekly", firmRole, { page: 1, x: 0.0988, y: 0.67, w: 0.02, h: 0.02 }),
    check("Monthly", firmRole, { page: 1, x: 0.161, y: 0.67, w: 0.02, h: 0.02 }),
    check("Quarterly", firmRole, { page: 1, x: 0.2263, y: 0.67, w: 0.02, h: 0.02 }),
    text("Charge date", firmRole, { page: 1, x: 0.2206, y: 0.7124, w: 0.2033, h: 0.028 }),
    text("Payment amount", firmRole, { page: 1, x: 0.0961, y: 0.7556, w: 0.3278, h: 0.028 }),
    text("Service sold", firmRole, { page: 1, x: 0.0961, y: 0.7997, w: 0.3278, h: 0.028 }),
    signature("Signature", clientRole, { page: 1, x: 0.0653, y: 0.9, w: 0.4449, h: 0.04 }),
    date("Date", clientRole, { page: 1, x: 0.6063, y: 0.9105, w: 0.3271, h: 0.028 }),
  ];
}

function poaFields(clientRole: string, firmRole: string): PlacedField[] {
  return [
    text("Name", clientRole, { page: 1, x: 0.0588, y: 0.1818, w: 0.4929, h: 0.02 }, true),
    text("Address", clientRole, { page: 1, x: 0.0588, y: 0.197, w: 0.4929, h: 0.03 }),
    text("SSN", clientRole, { page: 1, x: 0.5529, y: 0.1818, w: 0.1294, h: 0.02 }),
    text("ITIN", clientRole, { page: 1, x: 0.6882, y: 0.1818, w: 0.1235, h: 0.02 }),
    text("EIN", clientRole, { page: 1, x: 0.8176, y: 0.1818, w: 0.1235, h: 0.02 }),
    text("Telephone", clientRole, { page: 1, x: 0.5529, y: 0.2121, w: 0.2, h: 0.02 }),
    signature("Signature", clientRole, { page: 2, x: 0.06, y: 0.268, w: 0.34, h: 0.036 }),
    date("Date", clientRole, { page: 2, x: 0.42, y: 0.272, w: 0.15, h: 0.03 }),
    text("Title", clientRole, { page: 2, x: 0.5882, y: 0.2727, w: 0.3529, h: 0.0303 }),
    text("Printed name", clientRole, { page: 2, x: 0.0588, y: 0.3182, w: 0.3647, h: 0.0303 }, true),
    signature("Signature", firmRole, { page: 2, x: 0.484, y: 0.79, w: 0.35, h: 0.028 }),
    date("Date", firmRole, { page: 2, x: 0.8471, y: 0.793, w: 0.0941, h: 0.025 }),
  ];
}

function fieldsFor(kind: BothPartyKind, clientRole: string, firmRole: string) {
  switch (kind) {
    case "engagement":
      return taxEngagementFields(clientRole, firmRole);
    case "engagement_business":
      return businessEngagementFields(clientRole, firmRole);
    case "payment":
      return paymentFields(clientRole, firmRole);
    case "poa":
    case "poa_spouse":
    case "poa_business":
      return poaFields(clientRole, firmRole);
    default: {
      const exhaustive: never = kind;
      return exhaustive;
    }
  }
}

type RemoteTemplate = {
  id: number;
  external_id?: string | null;
  fields?: { type?: string }[];
  documents?: { filename?: string; fields?: { type?: string }[] }[];
};

function docusealKey() {
  const key = process.env.DOCUSEAL_API_KEY;
  if (!key) throw new Error("Add the DocuSeal API key before sending these documents.");
  return key;
}

async function docusealRequest(pathName: string, method: "GET" | "POST" | "PUT", body?: unknown) {
  const response = await providerFetch(`https://api.docuseal.com${pathName}`, {
    method,
    headers: { "X-Auth-Token": docusealKey(), "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    redirect: "error",
  });
  const payload = await response.json().catch(() => null) as { id?: number; error?: string; message?: string; data?: RemoteTemplate[] } | null;
  if (!response.ok) throw new Error(payload?.error || payload?.message || "DocuSeal did not accept the document.");
  return payload;
}

function hasSignature(template: RemoteTemplate | null | undefined) {
  const placed = template?.fields ?? template?.documents?.flatMap((document) => document.fields ?? []) ?? [];
  return placed.some((field) => field.type === "signature");
}

function usesFirmFile(template: RemoteTemplate | null | undefined, fileName: string) {
  return Boolean(template?.documents?.some((document) => document.filename === fileName)) && hasSignature(template);
}

async function templateDetail(id: number) {
  return docusealRequest(`/templates/${id}`, "GET") as Promise<RemoteTemplate | null>;
}

async function listedTemplates() {
  const payload = await docusealRequest("/templates?limit=100", "GET");
  return payload?.data ?? [];
}

async function firmPdf(fileName: string) {
  const bytes = await readFile(path.join(formsDir, fileName));
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  if (doc.getForm().getFields().length > 0) doc.getForm().flatten();
  return Buffer.from(await doc.save()).toString("base64");
}

async function createPdfTemplate(name: string, externalId: string, fileName: string, fields: PlacedField[]) {
  const payload = await docusealRequest("/templates/pdf", "POST", {
    name,
    external_id: externalId,
    documents: [{ name: fileName, file: await firmPdf(fileName), fields }],
  });
  if (!payload?.id) throw new Error("DocuSeal did not accept the document.");
  return payload.id;
}

export async function addPracticeDocumentsToDocuseal(): Promise<{ error: string | null; added: number }> {
  if (!process.env.DOCUSEAL_API_KEY) return { error: "Add the DocuSeal API key before sending these documents.", added: 0 };
  const db = packetDb();
  if (!db) return { error: "Connect the database before saving these documents.", added: 0 };
  const existing = await db.from("signing_templates").select("id,kind,docuseal_template_id");
  if (existing.error) return { error: "Could not read the documents.", added: 0 };
  const rows = (existing.data ?? []) as { id: string; kind: string | null; docuseal_template_id: number | null }[];
  const remote = await listedTemplates();
  let added = 0;
  for (const document of bothPartyDocuments) {
    const current = rows.find((row) => row.kind === document.kind);
    if (current?.docuseal_template_id && usesFirmFile(await templateDetail(current.docuseal_template_id), document.file)) continue;
    let localId = current?.id;
    if (!localId) {
      const inserted = await db.from("signing_templates").insert({
        name: document.name,
        kind: document.kind,
        signer_role: document.clientRole,
      }).select("id").single();
      if (inserted.error || !inserted.data) return { error: `Could not save ${document.name}.`, added };
      localId = (inserted.data as { id: string }).id;
    }
    let docusealId: number;
    try {
      if (current?.docuseal_template_id) {
        await docusealRequest(`/templates/${current.docuseal_template_id}`, "PUT", { archived: true }).catch(() => null);
      }
      const externalId = remote.some((row) => row.external_id === `${localId}-firm`) ? `${localId}-firm-${added + 1}` : `${localId}-firm`;
      docusealId = await createPdfTemplate(
        document.name,
        externalId,
        document.file,
        fieldsFor(document.kind, document.clientRole, document.firmRole),
      );
    } catch (error) {
      const detail = error instanceof Error ? error.message : "DocuSeal did not accept the document.";
      return { error: `${document.name}: ${detail}`, added };
    }
    const updated = await db.from("signing_templates").update({
      docuseal_template_id: docusealId,
      signer_role: document.clientRole,
      name: document.name,
      updated_at: new Date().toISOString(),
    }).eq("id", localId);
    if (updated.error) return { error: `${document.name} was created in DocuSeal, but it was not saved here.`, added };
    added += 1;
  }
  return { error: null, added };
}
