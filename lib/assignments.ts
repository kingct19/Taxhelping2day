import { firm } from "@/lib/firm";
import { isFirmSignatureKind } from "@/lib/practice-smartdocs";

export type PracticeAssignments = {
  signerName: string;
  signerEmail: string;
  preparerId: string | null;
  reviewerId: string | null;
  autoSign: string[];
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function defaultAssignments(): PracticeAssignments {
  return {
    signerName: firm.representative,
    signerEmail: firm.email,
    preparerId: null,
    reviewerId: null,
    autoSign: [],
  };
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "";
}

function autoSignList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const picked: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    const id = idOrNull(trimmed)?.toLowerCase() ?? null;
    const kept = id ?? (isFirmSignatureKind(trimmed) ? trimmed : null);
    if (kept && !picked.includes(kept)) picked.push(kept);
  }
  return picked;
}

export function signsAutomatically(autoSign: readonly string[], template: { id: string; kind?: string | null }): boolean {
  if (template.kind === "payment") return false;
  if (autoSign.includes(template.id)) return true;
  return typeof template.kind === "string" && template.kind.length > 0 && autoSign.includes(template.kind);
}

export function autoSignForDocuments(autoSign: readonly string[], documents: { id: string; kind: string | null }[]): string[] {
  const ids: string[] = [];
  for (const document of documents) {
    if (signsAutomatically(autoSign, document) && !ids.includes(document.id)) ids.push(document.id);
  }
  return ids;
}

function idOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(trimmed) ? trimmed : null;
}

export function parseAssignments(value: unknown): PracticeAssignments | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Partial<PracticeAssignments>;
  const signerName = text(record.signerName, 80);
  const signerEmail = text(record.signerEmail, 200).toLowerCase();
  if (!signerName || !emailPattern.test(signerEmail)) return null;
  return {
    signerName,
    signerEmail,
    preparerId: idOrNull(record.preparerId),
    reviewerId: idOrNull(record.reviewerId),
    autoSign: autoSignList(record.autoSign),
  };
}

export function assignmentsError(value: PracticeAssignments, teammateIds: string[], signatureOnFile = true, documentIds?: string[]): string | null {
  if (!value.signerName.trim() || value.signerName.trim().length > 80) return "Enter the firm signer's name.";
  if (!emailPattern.test(value.signerEmail.trim().toLowerCase())) return "Enter the email that should receive the firm's copy.";
  const known = new Set(teammateIds);
  if (value.preparerId && !known.has(value.preparerId)) return "Choose a teammate to prepare new files.";
  if (value.reviewerId && !known.has(value.reviewerId)) return "Choose a teammate to review new files.";
  if (value.autoSign.length > 0 && !signatureOnFile) return "Draw the firm signature before turning on automatic signing.";
  if (documentIds && value.autoSign.some((id) => !documentIds.includes(id))) return "Choose a document from the list.";
  return null;
}

export function readableAssignments(value: unknown): PracticeAssignments {
  return parseAssignments(value) ?? defaultAssignments();
}
