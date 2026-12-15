import { publicIntake, type ClientIntake } from "@/lib/client-intake";
import { isFilingNeed, type FilingNeed } from "@/lib/filing-needs";
import { isBookkeepingTier, type BookkeepingTier } from "@/lib/fee-schedule";
import type { DocumentOverrides, DocumentRequest } from "@/lib/season";
import { isDocumentKind, isServiceLine, type ServiceLine, type TaxpayerType } from "@/lib/types";

export type DeskCheck = { done: boolean; at: string | null };

export type DeskIssue = {
  id: string;
  area: "preparation" | "review";
  title: string;
  detail: string;
  priority: "low" | "normal" | "high";
  assigneeId: string | null;
  blocking: boolean;
  status: "open" | "resolved";
  checkKey: string | null;
  createdAt: string;
  resolvedAt: string | null;
};

export type ReturnDesk = {
  softwareName: string;
  softwareReference: string;
  softwareStatus: string;
  preparationChecks: Record<string, DeskCheck>;
  reviewChecks: Record<string, DeskCheck>;
  issues: DeskIssue[];
  preparedVersion: number | null;
  reviewedVersion: number | null;
  intakeAnswered: boolean;
  filingNeeds: FilingNeed[];
  agiCents: number | null;
  federalDirection: FederalDirection | null;
  federalCents: number | null;
  reviewPass: number;
  dataForm: ClientIntake | null;
  dataFormSavedAt: string | null;
  serviceChoices: ServiceChoices;
  serviceSavedAt: string | null;
  serviceWork: ServiceWork;
  letterServices: ServiceLine[] | null;
  documentOverrides: DocumentOverrides;
};

export type ServiceChoices = {
  bookkeepingMonths: number;
  bookkeepingTier: BookkeepingTier;
  payrollForms: number;
  auditRequested: boolean;
};

export function emptyServiceChoices(): ServiceChoices {
  return { bookkeepingMonths: 12, bookkeepingTier: "basic", payrollForms: 0, auditRequested: false };
}

export const serviceWorkIds = ["bookkeeping", "payroll", "estimates", "planning", "audit"] as const;
export type ServiceWorkId = (typeof serviceWorkIds)[number];
export const serviceWorkStates = ["todo", "doing", "done"] as const;
export type ServiceWorkState = (typeof serviceWorkStates)[number];
export type ServiceWork = Partial<Record<ServiceWorkId, ServiceWorkState>>;

export function isServiceWorkId(value: string): value is ServiceWorkId {
  return serviceWorkIds.some((id) => id === value);
}

export function isServiceWorkState(value: string): value is ServiceWorkState {
  return serviceWorkStates.some((state) => state === value);
}

export function serviceWorkLabel(id: ServiceWorkId): string {
  switch (id) {
    case "bookkeeping":
      return "Bookkeeping";
    case "payroll":
      return "Payroll";
    case "estimates":
      return "Quarterly estimates";
    case "planning":
      return "Tax planning";
    case "audit":
      return "Audit representation";
    default: {
      const exhaustive: never = id;
      return exhaustive;
    }
  }
}

export function serviceWorkStateLabel(state: ServiceWorkState): string {
  switch (state) {
    case "todo":
      return "Not started";
    case "doing":
      return "In progress";
    case "done":
      return "Finished";
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

export function serviceWorkDetail(state: ServiceWorkState): string {
  switch (state) {
    case "todo":
      return "The firm has this service and has not started the work.";
    case "doing":
      return "The firm is working on this now.";
    case "done":
      return "This service is finished for the year.";
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

export function serviceWorkTone(state: ServiceWorkState): "neutral" | "progress" | "success" {
  switch (state) {
    case "todo":
      return "neutral";
    case "doing":
      return "progress";
    case "done":
      return "success";
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

export function serviceWorkItems(
  services: readonly ServiceLine[],
  choices: ServiceChoices,
  stored: ServiceWork,
): { id: ServiceWorkId; state: ServiceWorkState }[] {
  const items: { id: ServiceWorkId; state: ServiceWorkState }[] = [];
  for (const id of serviceWorkIds) {
    if (id === "audit") {
      if (!choices.auditRequested) continue;
      items.push({ id, state: stored.audit ?? "todo" });
      continue;
    }
    if (!services.includes(id)) continue;
    items.push({ id, state: stored[id] ?? "todo" });
  }
  return items;
}

export function mergeServiceWork(
  services: readonly ServiceLine[],
  choices: ServiceChoices,
  stored: ServiceWork,
  reset = false,
): ServiceWork {
  const next: ServiceWork = {};
  for (const item of serviceWorkItems(services, choices, reset ? {} : stored)) next[item.id] = item.state;
  return next;
}

export const federalDirections = ["refund", "due"] as const;
export type FederalDirection = (typeof federalDirections)[number];

export type CheckItem = { key: string; label: string; required: boolean };

export function emptyDesk(): ReturnDesk {
  return {
    softwareName: "",
    softwareReference: "",
    softwareStatus: "",
    preparationChecks: {},
    reviewChecks: {},
    issues: [],
    preparedVersion: null,
    reviewedVersion: null,
    intakeAnswered: false,
    filingNeeds: [],
    agiCents: null,
    federalDirection: null,
    federalCents: null,
    reviewPass: 1,
    dataForm: null,
    dataFormSavedAt: null,
    serviceChoices: emptyServiceChoices(),
    serviceSavedAt: null,
    serviceWork: {},
    letterServices: null,
    documentOverrides: { added: [], removed: [] },
  };
}

const sharedPreparation: CheckItem[] = [
  { key: "income", label: "Income reconciled with the documents", required: true },
  { key: "software", label: "Tax software entry completed and left untransmitted", required: true },
  { key: "done", label: "Preparation completed", required: true },
];

export function preparationChecklist(type: TaxpayerType): CheckItem[] {
  switch (type) {
    case "individual":
      return [
        { key: "identity", label: "Personal information matches the data form", required: true },
        { key: "status", label: "Filing status reviewed", required: true },
        { key: "dependents", label: "Dependents and qualifying persons reviewed", required: false },
        { key: "ippin", label: "IRS identity protection PIN checked", required: false },
        { key: "prior", label: "Prior-year return reviewed", required: false },
        { key: "deductions", label: "Deductions reviewed", required: false },
        { key: "eic", label: "Earned income credit due diligence finished", required: false },
        { key: "othertax", label: "Other taxes reviewed", required: false },
        { key: "health", label: "Health insurance and Form 1095-A answered", required: false },
        { key: "payments", label: "Payments and estimates reviewed", required: false },
        { key: "states", label: "State section reviewed", required: false },
        { key: "bank", label: "Bank routing and account numbers checked", required: false },
        ...sharedPreparation,
      ];
    case "business":
      return [
        { key: "entity", label: "Entity information matches the business data form", required: true },
        { key: "books", label: "Books and statements reconciled", required: true },
        { key: "states", label: "State filing obligations evaluated", required: false },
        { key: "bank", label: "Bank routing and account numbers checked", required: false },
        ...sharedPreparation,
      ];
    case "nonprofit":
      return [
        { key: "org", label: "Organization information verified", required: true },
        { key: "books", label: "Books and contributions reviewed", required: true },
        { key: "states", label: "State filing obligations evaluated", required: false },
        ...sharedPreparation,
      ];
    default: {
      const exhaustive: never = type;
      return exhaustive;
    }
  }
}

const intakeGates: CheckItem[] = [
  { key: "data", label: "Data form is done", required: true },
  { key: "letter", label: "Engagement letter is signed", required: true },
  { key: "payment", label: "Payment authorization is signed", required: true },
  { key: "poa", label: "Taxpayer Form 2848 is signed", required: true },
  { key: "poa_spouse", label: "Spouse Form 2848 is signed, or not applicable", required: false },
  { key: "poa_business", label: "Business Form 2848 is signed, or not applicable", required: false },
];

export function reviewChecklist(type: TaxpayerType): CheckItem[] {
  switch (type) {
    case "individual":
      return [
        ...intakeGates,
        { key: "status", label: "Filing status reviewed", required: false },
        { key: "identity", label: "Personal information matches the data form", required: false },
        { key: "dependents", label: "Dependents reviewed", required: false },
        { key: "ippin", label: "Identity protection PIN checked", required: false },
        { key: "prior", label: "Prior-year return reviewed", required: false },
        { key: "income", label: "Income reconciled with supporting documents", required: true },
        { key: "deductions", label: "Deductions reviewed", required: false },
        { key: "eic", label: "Earned income credit due diligence reviewed", required: false },
        { key: "othertax", label: "Other taxes reviewed", required: false },
        { key: "payments", label: "Payments and estimates reviewed", required: false },
        { key: "health", label: "Health insurance and Form 1095-A answered", required: false },
        { key: "states", label: "State section reviewed", required: false },
        { key: "bank", label: "Bank numbers and fee checked", required: false },
        { key: "approved", label: "Signatures and the final return version approved", required: true },
      ];
    case "business":
      return [
        ...intakeGates,
        { key: "entity", label: "Entity information reviewed", required: false },
        { key: "books", label: "Books reconciled with supporting documents", required: true },
        { key: "income", label: "Income reconciled with supporting documents", required: true },
        { key: "states", label: "State return requirements reviewed", required: false },
        { key: "bank", label: "Bank numbers and fee checked", required: false },
        { key: "approved", label: "Final return version approved", required: true },
      ];
    case "nonprofit":
      return [
        ...intakeGates,
        { key: "org", label: "Organization information reviewed", required: false },
        { key: "books", label: "Books and contributions reconciled", required: true },
        { key: "income", label: "Income reconciled with supporting documents", required: true },
        { key: "approved", label: "Final return version approved", required: true },
      ];
    default: {
      const exhaustive: never = type;
      return exhaustive;
    }
  }
}

function isCheck(value: unknown): value is DeskCheck {
  if (!value || typeof value !== "object") return false;
  const row = value as { done?: unknown; at?: unknown };
  return typeof row.done === "boolean" && (row.at === null || typeof row.at === "string");
}

function checks(value: unknown): Record<string, DeskCheck> {
  if (!value || typeof value !== "object") return {};
  const next: Record<string, DeskCheck> = {};
  for (const [key, row] of Object.entries(value)) {
    if (isCheck(row)) next[key] = { done: row.done, at: row.at };
  }
  return next;
}

function isIssue(value: unknown): value is DeskIssue {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<DeskIssue>;
  return typeof row.id === "string"
    && (row.area === "preparation" || row.area === "review")
    && typeof row.title === "string"
    && typeof row.detail === "string"
    && (row.priority === "low" || row.priority === "normal" || row.priority === "high")
    && (row.assigneeId === null || typeof row.assigneeId === "string")
    && typeof row.blocking === "boolean"
    && (row.status === "open" || row.status === "resolved")
    && (row.checkKey === null || typeof row.checkKey === "string")
    && typeof row.createdAt === "string"
    && (row.resolvedAt === null || typeof row.resolvedAt === "string");
}

export function parseDesk(value: unknown): ReturnDesk {
  const blank = emptyDesk();
  if (!value || typeof value !== "object") return blank;
  const row = value as Partial<ReturnDesk>;
  return {
    softwareName: typeof row.softwareName === "string" ? row.softwareName.slice(0, 80) : "",
    softwareReference: typeof row.softwareReference === "string" ? row.softwareReference.slice(0, 80) : "",
    softwareStatus: typeof row.softwareStatus === "string" ? row.softwareStatus.slice(0, 80) : "",
    preparationChecks: checks(row.preparationChecks),
    reviewChecks: checks(row.reviewChecks),
    issues: Array.isArray(row.issues) ? row.issues.filter(isIssue) : [],
    preparedVersion: typeof row.preparedVersion === "number" ? row.preparedVersion : null,
    reviewedVersion: typeof row.reviewedVersion === "number" ? row.reviewedVersion : null,
    intakeAnswered: row.intakeAnswered === true,
    filingNeeds: Array.isArray(row.filingNeeds) ? row.filingNeeds.filter((need): need is FilingNeed => typeof need === "string" && isFilingNeed(need)) : [],
    agiCents: cents(row.agiCents),
    federalDirection: direction(row.federalDirection),
    federalCents: cents(row.federalCents),
    reviewPass: reviewPass(row.reviewPass),
    dataForm: row.dataForm && typeof row.dataForm === "object" ? publicIntake(row.dataForm) : null,
    dataFormSavedAt: typeof row.dataFormSavedAt === "string" ? row.dataFormSavedAt.slice(0, 40) : null,
    serviceChoices: serviceChoices(row.serviceChoices),
    serviceSavedAt: typeof row.serviceSavedAt === "string" ? row.serviceSavedAt.slice(0, 40) : null,
    serviceWork: serviceWork(row.serviceWork),
    letterServices: letterServices(row.letterServices),
    documentOverrides: documentOverrides(row.documentOverrides),
  };
}

export const documentOverrideLimit = 30;

function overrideRequest(value: unknown): DocumentRequest | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<DocumentRequest>;
  if (typeof row.title !== "string" || !row.title.trim() || typeof row.kind !== "string" || !isDocumentKind(row.kind)) return null;
  return {
    kind: row.kind,
    title: row.title.trim().slice(0, 120),
    detail: typeof row.detail === "string" ? row.detail.slice(0, 500) : "",
    required: row.required === true,
  };
}

function documentOverrides(value: unknown): DocumentOverrides {
  if (!value || typeof value !== "object") return { added: [], removed: [] };
  const row = value as { added?: unknown; removed?: unknown };
  const added = Array.isArray(row.added) ? row.added.flatMap((item) => overrideRequest(item) ?? []) : [];
  const removed = Array.isArray(row.removed) ? row.removed.filter((item): item is string => typeof item === "string").map((item) => item.slice(0, 120)) : [];
  return { added: added.slice(0, documentOverrideLimit), removed: [...new Set(removed)].slice(0, documentOverrideLimit) };
}

function serviceWork(value: unknown): ServiceWork {
  if (!value || typeof value !== "object") return {};
  const row = value as Record<string, unknown>;
  const next: ServiceWork = {};
  for (const id of serviceWorkIds) {
    const raw = row[id];
    if (typeof raw === "string" && isServiceWorkState(raw)) next[id] = raw;
  }
  return next;
}

function serviceChoices(value: unknown): ServiceChoices {
  const blank = emptyServiceChoices();
  if (!value || typeof value !== "object") return blank;
  const row = value as Partial<ServiceChoices>;
  const months = row.bookkeepingMonths;
  const forms = row.payrollForms;
  return {
    bookkeepingMonths: typeof months === "number" && Number.isInteger(months) && months >= 1 && months <= 12 ? months : blank.bookkeepingMonths,
    bookkeepingTier: typeof row.bookkeepingTier === "string" && isBookkeepingTier(row.bookkeepingTier) ? row.bookkeepingTier : blank.bookkeepingTier,
    payrollForms: typeof forms === "number" && Number.isInteger(forms) && forms >= 0 && forms <= 500 ? forms : blank.payrollForms,
    auditRequested: row.auditRequested === true,
  };
}

function letterServices(value: unknown): ServiceLine[] | null {
  if (!Array.isArray(value)) return null;
  return value.filter((item): item is ServiceLine => typeof item === "string" && isServiceLine(item));
}

function reviewPass(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) return 1;
  return Math.min(value, 5);
}

function cents(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 100_000_000_000) return null;
  return value;
}

function direction(value: unknown): FederalDirection | null {
  if (value === "refund" || value === "due") return value;
  return null;
}

export function missingRequiredChecks(items: CheckItem[], saved: Record<string, DeskCheck>): string[] {
  return items.filter((item) => item.required && !saved[item.key]?.done).map((item) => item.label);
}

export function recordedCheckCount(saved: Record<string, DeskCheck>): number {
  return Object.keys(saved).length;
}
