import { filesJointly } from "@/lib/client-intake";
import type { FilingNeed, IntakeAnswers } from "@/lib/filing-needs";
import { emptyIntake } from "@/lib/filing-needs";
import { intakeFormsComplete } from "@/lib/intake-forms";
import { clientOwes, type RequestThread } from "@/lib/request-thread";
import { corporateFilingType, filingTypesOf, isTaxpayerType, type DocumentKind, type DocumentRecord, type Profile, type ServiceLine, type SignatureRecord, type TaxpayerType } from "@/lib/types";

export const seasonStages = ["profile", "scope", "letter", "documents", "ready"] as const;
export type SeasonStage = (typeof seasonStages)[number];

export type DocumentRequest = {
  kind: DocumentKind;
  title: string;
  detail: string;
  required: boolean;
};

const photoId: DocumentRequest = {
  kind: "photo_id",
  title: "Photo ID",
  detail: "The taxpayer's current driver's license or state ID.",
  required: true,
};

const socialSecurity: DocumentRequest = {
  kind: "other",
  title: "Social Security cards",
  detail: "A Social Security card for every person in the household.",
  required: true,
};

const spouseLicense: DocumentRequest = {
  kind: "photo_id",
  title: "Spouse driver's license",
  detail: "The spouse's current driver's license or state ID. Asked only when the return has a spouse.",
  required: true,
};

export const bankAccessRequest: DocumentRequest = {
  kind: "other",
  title: "Bank statements or access",
  detail: "Upload bank and card statements, add the firm as an accountant user on each account, or send the login through a secure message.",
  required: true,
};

export function serviceDocumentRequests(lines: readonly ServiceLine[] = []): DocumentRequest[] {
  if (lines.includes("bookkeeping")) return [photoId, bankAccessRequest];
  return [
    photoId,
    {
      kind: "other",
      title: "Books and statements",
      detail: "Bank and card statements, or the books those statements support.",
      required: true,
    },
  ];
}

const priorReturn: DocumentRequest = {
  kind: "prior_return",
  title: "Last year's return",
  detail: "So filing status, depreciation, and carryovers come forward.",
  required: true,
};

function extraRequest(title: string, detail: string): DocumentRequest {
  return { kind: "other", title, detail, required: true };
}

function scopedDocumentRequests(type: TaxpayerType, needs: FilingNeed[]): DocumentRequest[] {
  const selected = new Set(needs);
  const extras: DocumentRequest[] = [];
  const add = (need: FilingNeed, request: DocumentRequest) => {
    if (selected.has(need)) extras.push(request);
  };
  switch (type) {
    case "individual":
      add("wages", { kind: "w2", title: "W-2s", detail: "Every wage statement you received.", required: true });
      if (selected.has("retirement") || selected.has("investments")) {
        extras.push({ kind: "1099", title: "1099s", detail: "Retirement, interest, and brokerage forms for the items you selected.", required: true });
      }
      add("self_employment", extraRequest("Self-employment records", "Income and expenses for the work you run yourself."));
      add("rental", extraRequest("Rental records", "Rent received and the expenses for each property."));
      add("farm", extraRequest("Farm records", "Farm income and expenses for the year."));
      add("k1", { kind: "other", title: "Schedule K-1s", detail: "Every Schedule K-1 received for the year.", required: true });
      add("mortgage", extraRequest("Mortgage interest", "Form 1098 or the lender's year-end statement."));
      add("dependents", extraRequest("Dependent information", "Records for the people you claim."));
      break;
    case "business":
      add("books", { kind: "other", title: "Books and statements", detail: "Year-end books, or the bank and card statements the books will come from.", required: true });
      add("payroll", extraRequest("Payroll reports", "Payroll reports for the year."));
      add("assets", extraRequest("Fixed asset schedule", "Equipment and other assets bought, sold, or still in use."));
      add("loans", extraRequest("Loan statements", "Loan balances and interest for the year."));
      break;
    case "nonprofit":
      add("books", { kind: "other", title: "Organization books", detail: "Contributions, expenses, and last year's information return.", required: true });
      break;
    default: {
      const exhaustive: never = type;
      return exhaustive;
    }
  }
  const identity = type === "individual" ? [photoId, socialSecurity, priorReturn] : [photoId, priorReturn];
  return [...identity, ...extras];
}

export function scopeHousehold(
  requests: DocumentRequest[],
  profile: Pick<Profile, "taxpayerType" | "spouseName" | "intake"> | null | undefined,
  needs: readonly string[] = [],
): DocumentRequest[] {
  if (!profile || profile.taxpayerType !== "individual") return requests;
  const spouse = filesJointly(profile);
  return requests.flatMap((request) => {
    if (request.title === spouseLicense.title && !spouse) return [];
    if (request.title === "Farm records" && !needs.includes("farm")) return [];
    if (request.title === "Schedule K-1s" && !needs.includes("k1")) return [];
    return [{ ...request }];
  });
}

export function standardDocuments(type: TaxpayerType): DocumentRequest[] {
  switch (type) {
    case "individual":
      return [
        photoId,
        socialSecurity,
        spouseLicense,
        priorReturn,
        { kind: "w2", title: "W-2s", detail: "Every wage statement from a job. Skip this if there were no wages.", required: false },
        { kind: "1099", title: "1099s", detail: "Interest, dividends, retirement, and contract income, if any.", required: false },
        { kind: "other", title: "Farm records", detail: "Farm income and expenses. Asked only when this return includes farm activity.", required: false },
        { kind: "other", title: "Schedule K-1s", detail: "Every Schedule K-1 received for the year. Asked only when this return includes a K-1.", required: false },
      ];
    case "business":
      return [
        { kind: "other", title: "Photo ID of the responsible person", detail: "A current identification card for the person who signs the business return.", required: true },
        { kind: "other", title: "EIN letter", detail: "The IRS letter that assigned the employer identification number.", required: true },
        { kind: "prior_return", title: "Last year's Form 1120", detail: "The business return filed last year. Skip this for a new entity.", required: false },
        { kind: "other", title: "Profit and loss", detail: "Income and expenses for the year.", required: true },
        { kind: "other", title: "Balance sheet", detail: "Assets, liabilities, and equity at year end.", required: true },
        { kind: "other", title: "Bank and card statements", detail: "Statements for every business account, if the books are not enough.", required: false },
      ];
    case "nonprofit":
      return [
        { kind: "other", title: "Photo ID of an officer", detail: "A current identification card for an officer who signs the return.", required: true },
        { kind: "other", title: "IRS determination letter", detail: "The letter that recognizes the organization as tax-exempt.", required: true },
        { kind: "prior_return", title: "Last year's Form 990", detail: "The information return filed last year. Skip this for a new organization.", required: false },
        { kind: "other", title: "Revenue and expenses", detail: "The year's statement of activities.", required: true },
        { kind: "other", title: "Contribution records", detail: "Gifts, grants, and donor records, if the organization received any.", required: false },
        { kind: "other", title: "Program expenses", detail: "What the organization spent on its programs.", required: true },
      ];
    default: {
      const exhaustive: never = type;
      return exhaustive;
    }
  }
}

export function corporateDocuments(): DocumentRequest[] {
  return [
    { kind: "other", title: "Photo ID of the responsible person", detail: "A current identification card for the officer or partner who signs the return.", required: true },
    { kind: "other", title: "EIN letter", detail: "The IRS letter that assigned the employer identification number.", required: true },
    { kind: "other", title: "Entity election", detail: "The IRS acceptance of Form 2553 or Form 8832, if the entity elected S corporation or corporate treatment.", required: false },
    { kind: "prior_return", title: "Last year's Form 1120, 1120-S, or 1065", detail: "The entity return filed last year. Skip this for a new entity.", required: false },
    { kind: "other", title: "Profit and loss", detail: "Income and expenses for the year.", required: true },
    { kind: "other", title: "Balance sheet", detail: "Assets, liabilities, and equity at year end.", required: true },
    { kind: "other", title: "Owners and ownership", detail: "Each shareholder or partner, their ownership percentage, and any change during the year. Their K-1s come from this.", required: true },
    { kind: "other", title: "Officer pay and distributions", detail: "Officer wages, guaranteed payments, and owner distributions for the year.", required: false },
    { kind: "other", title: "Payroll reports", detail: "Quarterly Forms 941 and the year-end W-2 and W-3, if the entity has employees.", required: false },
    { kind: "other", title: "Fixed asset schedule", detail: "Equipment and other assets bought, sold, or still in use.", required: false },
    { kind: "other", title: "Loan statements", detail: "Loan balances and interest for the year.", required: false },
    { kind: "other", title: "Bank and card statements", detail: "Statements for every entity account, if the books are not enough.", required: false },
  ];
}

export function builtInDocuments(id: string): DocumentRequest[] {
  if (isTaxpayerType(id)) return standardDocuments(id);
  if (id === corporateFilingType) return corporateDocuments();
  return [];
}

export type CatalogLists = {
  types: { id: string; documents: DocumentRequest[] }[];
};

export type DocumentOverrides = { added: DocumentRequest[]; removed: string[] };

export function documentsForId(id: string, catalog?: CatalogLists): DocumentRequest[] {
  const listed = catalog?.types.find((type) => type.id === id)?.documents;
  if (listed) return listed;
  return builtInDocuments(id);
}

export function applyDocumentOverrides(requests: DocumentRequest[], overrides?: DocumentOverrides | null): DocumentRequest[] {
  if (!overrides) return requests;
  const removed = new Set(overrides.removed);
  const kept = requests.filter((request) => !removed.has(request.title));
  const added = overrides.added.filter((request) => !removed.has(request.title) && !kept.some((item) => item.title === request.title));
  return [...kept, ...added];
}

export type DocumentSetRow = { title: string; required: boolean; origin: "standard" | "added" | "removed" };

export function documentSetRows(standard: DocumentRequest[], overrides: DocumentOverrides): DocumentSetRow[] {
  const removed = new Set(overrides.removed);
  const rows: DocumentSetRow[] = standard.map((request) => ({ title: request.title, required: request.required, origin: removed.has(request.title) ? "removed" : "standard" }));
  for (const request of overrides.added) {
    if (!rows.some((row) => row.title === request.title)) rows.push({ title: request.title, required: request.required, origin: "added" });
  }
  return rows;
}

export function documentsForIds(ids: readonly string[], catalog?: CatalogLists): DocumentRequest[] {
  const merged = new Map<string, DocumentRequest>();
  for (const id of ids) {
    for (const request of documentsForId(id, catalog)) {
      const existing = merged.get(request.title);
      if (!existing) merged.set(request.title, { ...request });
      else if (request.required) existing.required = true;
    }
  }
  return [...merged.values()];
}

export function documentsForTypes(types: readonly TaxpayerType[]): DocumentRequest[] {
  const merged = new Map<string, DocumentRequest>();
  for (const type of types) {
    for (const request of standardDocuments(type)) {
      const existing = merged.get(request.title);
      if (!existing) merged.set(request.title, { ...request });
      else if (request.required) existing.required = true;
    }
  }
  return [...merged.values()];
}

export function documentRequests(type: TaxpayerType, needs?: FilingNeed[]): DocumentRequest[] {
  if (needs) return scopedDocumentRequests(type, needs);

  switch (type) {
    case "individual":
      return [
        photoId,
        socialSecurity,
        priorReturn,
        {
          kind: "w2",
          title: "W-2s",
          detail: "Every wage statement you received. Skip this if you had no wages.",
          required: false,
        },
        {
          kind: "1099",
          title: "1099s",
          detail: "Interest, retirement, contract, and brokerage forms, if you received any.",
          required: false,
        },
      ];
    case "business":
      return [
        photoId,
        priorReturn,
        {
          kind: "other",
          title: "Books and statements",
          detail: "Year-end books, or the bank and card statements the books will come from.",
          required: true,
        },
        {
          kind: "1099",
          title: "1099s",
          detail: "Forms issued to the business, if any.",
          required: false,
        },
      ];
    case "nonprofit":
      return [
        photoId,
        priorReturn,
        {
          kind: "other",
          title: "Organization books",
          detail: "Contributions, expenses, and last year's information return.",
          required: true,
        },
      ];
    default: {
      const exhaustive: never = type;
      return exhaustive;
    }
  }
}

export function receivedRequest(request: DocumentRequest, documents: DocumentRecord[]): boolean {
  return documents.some((document) => document.kind === request.kind);
}

function threadMatches(body: string, title: string): boolean {
  return body === title || body.startsWith(`Organizer: ${title}.`);
}

export function returnStillNeedsDocuments(requests: DocumentRequest[], documents: DocumentRecord[], threads: RequestThread[]): boolean {
  const used = new Set<string>();
  return requests.some((request) => {
    if (!request.required) return false;
    const matched = threads.filter((thread) => threadMatches(thread.root.body, request.title));
    if (matched.some((thread) => thread.latest.requestState && clientOwes(thread.latest.requestState))) return true;
    if (matched.some((thread) => thread.latest.requestState && !clientOwes(thread.latest.requestState))) return false;
    const file = documents.find((document) => document.kind === request.kind && !used.has(document.id));
    if (!file) return true;
    used.add(file.id);
    return false;
  });
}

function missingRequests(requests: DocumentRequest[], documents: DocumentRecord[]): boolean {
  const remaining = new Map<DocumentKind, number>();
  for (const document of documents) remaining.set(document.kind, (remaining.get(document.kind) ?? 0) + 1);
  return requests.some((request) => {
    if (!request.required) return false;
    const left = remaining.get(request.kind) ?? 0;
    if (left <= 0) return true;
    remaining.set(request.kind, left - 1);
    return false;
  });
}

export function seasonFor(
  profile: Profile,
  signatures: SignatureRecord[],
  documents: DocumentRecord[],
  intake: IntakeAnswers = emptyIntake(),
  catalog?: CatalogLists,
  scope?: { threads: RequestThread[]; filingTypeId: string; overrides?: DocumentOverrides | null },
  dataReady?: boolean,
): SeasonStage {
  if (!profile.name || !profile.address || !profile.taxIdLast4) return "profile";
  if (!intake.answered) return "scope";
  const signed = intakeFormsComplete(profile, signatures, undefined, dataReady);
  const scoped = scopeHousehold(
    scope
      ? intake.answered
        ? documentsForId(scope.filingTypeId, catalog)
        : isTaxpayerType(scope.filingTypeId)
          ? documentRequests(scope.filingTypeId)
          : documentRequests(profile.taxpayerType)
      : intake.answered
        ? documentsForIds(filingTypesOf(profile), catalog)
        : documentRequests(profile.taxpayerType),
    profile,
    intake.needs,
  );
  const requests = applyDocumentOverrides(scoped, scope?.overrides);
  const missing = scope ? returnStillNeedsDocuments(requests, documents, scope.threads) : missingRequests(requests, documents);
  if (!signed) return "letter";
  if (missing) return "documents";
  return "ready";
}

export function serviceSeasonFor(
  profile: Profile,
  signatures: SignatureRecord[],
  documents: DocumentRecord[],
  threads: RequestThread[],
  saved: boolean,
  services: readonly ServiceLine[] = [],
  overrides?: DocumentOverrides | null,
): SeasonStage {
  if (!profile.name || !profile.address || !profile.phone || !profile.taxIdLast4) return "profile";
  if (!saved || !intakeFormsComplete(profile, signatures, undefined, saved, services)) return "letter";
  if (returnStillNeedsDocuments(applyDocumentOverrides(serviceDocumentRequests(services), overrides), documents, threads)) return "documents";
  return "ready";
}

export function isSeasonStage(value: string): value is SeasonStage {
  return seasonStages.some((stage) => stage === value);
}

export function seasonLabel(stage: SeasonStage): string {
  switch (stage) {
    case "profile":
      return "Your details";
    case "scope":
      return "What you are filing";
    case "documents":
      return "Documents";
    case "letter":
      return "Intake forms";
    case "ready":
      return "Ready to prepare";
    default: {
      const exhaustive: never = stage;
      return exhaustive;
    }
  }
}

export function seasonHeadline(stage: SeasonStage): string {
  switch (stage) {
    case "profile":
      return "Start with your details";
    case "scope":
      return "Tell us what you are filing";
    case "documents":
      return "Send the records for this return";
    case "letter":
      return "Complete your intake forms";
    case "ready":
      return "Your return is ready for preparation";
    default: {
      const exhaustive: never = stage;
      return exhaustive;
    }
  }
}

export function seasonDetail(stage: SeasonStage): string {
  switch (stage) {
    case "profile":
      return "Your name, address, and taxpayer ID are used on the engagement letter and any forms we prepare. Enter them once.";
    case "scope":
      return "Choose every return you are filing. A job and a business are both listed, and each one has its own document list.";
    case "documents":
      return "Upload the records for what you are filing. The firm reviews them after the intake forms are signed.";
    case "letter":
      return "Finish the data form, credit and bank authorization, engagement letter, and each required power of attorney before you send documents.";
    case "ready":
      return "The letter is signed and the records are in. Preparation can start.";
    default: {
      const exhaustive: never = stage;
      return exhaustive;
    }
  }
}

export function seasonAction(stage: SeasonStage): string {
  switch (stage) {
    case "profile":
      return "Enter your details";
    case "scope":
      return "Choose what you are filing";
    case "documents":
      return "Upload documents";
    case "letter":
      return "Review and sign";
    case "ready":
      return "Message the firm";
    default: {
      const exhaustive: never = stage;
      return exhaustive;
    }
  }
}

export function seasonHref(stage: SeasonStage): string {
  switch (stage) {
    case "profile":
      return "/portal/profile";
    case "scope":
      return "/portal/documents#filing";
    case "documents":
      return "/portal/documents";
    case "letter":
      return "/portal/engagement";
    case "ready":
      return "/portal#message";
    default: {
      const exhaustive: never = stage;
      return exhaustive;
    }
  }
}

export function missingRequired(profile: Profile, documents: DocumentRecord[], intake: IntakeAnswers = emptyIntake(), catalog?: CatalogLists): string[] {
  const requests = scopeHousehold(
    intake.answered ? documentsForIds(filingTypesOf(profile), catalog) : documentRequests(profile.taxpayerType),
    profile,
    intake.needs,
  );
  const remaining = new Map<DocumentKind, number>();
  for (const document of documents) remaining.set(document.kind, (remaining.get(document.kind) ?? 0) + 1);
  return requests.filter((request) => {
    if (!request.required) return false;
    const left = remaining.get(request.kind) ?? 0;
    if (left <= 0) return true;
    remaining.set(request.kind, left - 1);
    return false;
  }).map((request) => request.title);
}
