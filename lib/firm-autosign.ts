import { createHash } from "node:crypto";

export type FirmTemplateField = {
  name?: string;
  type?: string;
  role?: string;
  submitter_uuid?: string;
  preferences?: { format?: string };
};

export type FirmTemplate = {
  submitters?: { name?: string; uuid?: string }[];
  fields?: FirmTemplateField[];
  documents?: { fields?: FirmTemplateField[] }[];
};

export type FirmStamp = {
  fields: { name: string; default_value: string; readonly: true }[];
  signedAt: string;
  dateLabel: string;
};

export function signatureFingerprint(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function formatFirmDate(at: Date, format: string | undefined): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at);
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  const day = parts.find((part) => part.type === "day")?.value ?? "";
  const year = parts.find((part) => part.type === "year")?.value ?? "";
  switch (format) {
    case "DD/MM/YYYY":
      return `${day}/${month}/${year}`;
    case "YYYY-MM-DD":
      return `${year}-${month}-${day}`;
    case "MM/DD/YYYY":
    default:
      return `${month}/${day}/${year}`;
  }
}

function firmFields(template: FirmTemplate, firmRole: string): FirmTemplateField[] {
  const submitter = template.submitters?.find((person) => person.name?.trim() === firmRole);
  const uuid = submitter?.uuid;
  const fields = [
    ...(template.fields ?? []),
    ...(template.documents ?? []).flatMap((document) => document.fields ?? []),
  ];
  const seen = new Set<string>();
  return fields.filter((field) => {
    const firmField = field.role?.trim() === firmRole || Boolean(uuid && field.submitter_uuid === uuid);
    if (!firmField) return false;
    const key = `${field.type ?? ""}:${field.name ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function firmStampFields(input: {
  template: FirmTemplate;
  firmRole: string;
  signaturePngBase64: string;
  signedAt: Date;
}): FirmStamp | null {
  const fields = firmFields(input.template, input.firmRole);
  const signatures = fields.filter((field) => field.type === "signature" && field.name?.trim());
  if (signatures.length === 0) return null;
  const dates = fields.filter((field) => field.type === "date" && field.name?.trim());
  const dateLabel = formatFirmDate(input.signedAt, dates[0]?.preferences?.format);
  return {
    signedAt: input.signedAt.toISOString(),
    dateLabel,
    fields: [
      ...signatures.map((field) => ({ name: field.name!.trim(), default_value: input.signaturePngBase64, readonly: true as const })),
      ...dates.map((field) => ({ name: field.name!.trim(), default_value: formatFirmDate(input.signedAt, field.preferences?.format), readonly: true as const })),
    ],
  };
}
