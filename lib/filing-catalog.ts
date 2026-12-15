import { defaultFeeSchedule, parseFeeSchedule, type FeeSchedule } from "@/lib/fee-schedule";
import { defaultServiceCards, parseServiceCards, type ServiceCard } from "@/lib/service-cards";
import { builtInDocuments } from "@/lib/season";
import { corporateFilingType, documentKinds, isTaxpayerType, taxFormFor, taxpayerTypeLabel, taxpayerTypes, type DocumentKind, type TaxpayerType } from "@/lib/types";

export type CatalogDocument = {
  id: string;
  title: string;
  detail: string;
  kind: DocumentKind;
  required: boolean;
};

export type CatalogType = {
  id: string;
  label: string;
  form: string;
  retired: boolean;
  feeCents: number | null;
  documents: CatalogDocument[];
  introduced?: string[];
};

export type FilingCatalog = {
  types: CatalogType[];
  rates: FeeSchedule;
  serviceCards: ServiceCard[];
};

const idPattern = /^[a-z0-9-]{1,40}$/;

function builtInType(id: string, label: string, form: string): CatalogType {
  const documents = builtInDocuments(id);
  return {
    id,
    label,
    form,
    retired: false,
    feeCents: null,
    documents: documents.map((document, index) => ({
      id: `${id}-${index + 1}`,
      title: document.title,
      detail: document.detail,
      kind: document.kind,
      required: document.required,
    })),
    introduced: documents.map((document) => document.title),
  };
}

export function defaultFilingCatalog(): FilingCatalog {
  return {
    rates: defaultFeeSchedule(),
    serviceCards: defaultServiceCards(),
    types: [
      ...taxpayerTypes.map((id) => builtInType(id, taxpayerTypeLabel(id), taxFormFor(id))),
      builtInType(corporateFilingType, "Corporate tax", "1120/1120-S/1065"),
    ],
  };
}

function introducedTitles(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return [...new Set(value.flatMap((item) => {
    const title = typeof item === "string" ? item.trim().slice(0, 120) : "";
    return title ? [title] : [];
  }))];
}

function documentId(typeId: string, title: string, taken: Set<string>): string {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 20) || "doc";
  let id = `${typeId}-${slug}`.slice(0, 40);
  let count = 2;
  while (taken.has(id) || !idPattern.test(id)) {
    id = `${typeId}-${slug}-${count}`.slice(0, 40);
    count += 1;
  }
  taken.add(id);
  return id;
}

function mergeTypeDocuments(saved: CatalogType, fallback: CatalogType): CatalogType {
  const legacy = saved.introduced == null;
  const known = new Set(saved.introduced ?? []);
  const taken = new Set(saved.documents.map((document) => document.id));
  const additions = fallback.documents.flatMap((document) => {
    if (saved.documents.some((item) => item.title === document.title)) return [];
    if (!legacy && known.has(document.title)) return [];
    const id = taken.has(document.id) ? documentId(saved.id, document.title, taken) : document.id;
    taken.add(id);
    return [{ ...document, id }];
  });
  return {
    ...saved,
    documents: [...saved.documents, ...additions],
    introduced: [...new Set([...fallback.documents.map((document) => document.title), ...(saved.introduced ?? [])])],
  };
}

function cleanDocument(value: unknown, index: number, typeId: string): CatalogDocument | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<CatalogDocument>;
  const title = String(row.title ?? "").trim().slice(0, 120);
  if (!title) return null;
  const kind = documentKinds.find((item) => item === row.kind) ?? "other";
  const id = String(row.id ?? "").trim().toLowerCase();
  return {
    id: idPattern.test(id) ? id : `${typeId}-doc-${index + 1}`,
    title,
    detail: String(row.detail ?? "").trim().slice(0, 400),
    kind,
    required: row.required === true,
  };
}

function cleanType(value: unknown): CatalogType | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<CatalogType>;
  const id = String(row.id ?? "").trim().toLowerCase();
  const label = String(row.label ?? "").trim().slice(0, 80);
  const form = String(row.form ?? "").trim().slice(0, 20);
  if (!idPattern.test(id) || !label || !form) return null;
  const documents = Array.isArray(row.documents) ? row.documents.flatMap((document, index) => {
    const cleaned = cleanDocument(document, index, id);
    return cleaned ? [cleaned] : [];
  }).slice(0, 40) : [];
  return { id, label, form, retired: row.retired === true, feeCents: catalogFee(row.feeCents), documents, introduced: introducedTitles(row.introduced) };
}

function catalogFee(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0 || value > 100_000_000) return null;
  return value;
}

export function parseFilingCatalog(value: unknown): FilingCatalog {
  const fallback = defaultFilingCatalog();
  const rows = value && typeof value === "object" && Array.isArray((value as FilingCatalog).types)
    ? (value as FilingCatalog).types.flatMap((row) => {
      const cleaned = cleanType(row);
      return cleaned ? [cleaned] : [];
    })
    : [];
  const byId = new Map(rows.map((row) => [row.id, row]));
  const types = fallback.types.map((row) => {
    const saved = byId.get(row.id);
    return saved ? mergeTypeDocuments(saved, row) : row;
  });
  for (const row of rows) {
    if (!types.some((item) => item.id === row.id)) types.push(row);
  }
  const rates = parseFeeSchedule(value && typeof value === "object" ? (value as { rates?: unknown }).rates : undefined);
  const serviceCards = parseServiceCards(value && typeof value === "object" ? (value as { serviceCards?: unknown }).serviceCards : undefined);
  return { types: types.slice(0, 30), rates, serviceCards };
}

export function catalogType(catalog: FilingCatalog, id: string): CatalogType | null {
  return catalog.types.find((item) => item.id === id) ?? null;
}

export function catalogLabel(catalog: FilingCatalog, id: string): string {
  return catalog.types.find((item) => item.id === id)?.label ?? (isTaxpayerType(id) ? taxpayerTypeLabel(id) : id);
}

export function returnTaxpayerType(id: string): TaxpayerType {
  if (isTaxpayerType(id)) return id;
  return "business";
}

export function filingTypeSlug(label: string, taken: readonly string[]): string {
  const base = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32);
  const stem = base && !taxpayerTypes.some((item) => item === base) ? base : `custom-${base || "return"}`;
  let id = stem.slice(0, 40);
  let count = 2;
  while (taken.includes(id) || !idPattern.test(id)) {
    id = `${stem.slice(0, 34)}-${count}`.slice(0, 40);
    count += 1;
  }
  return id;
}
