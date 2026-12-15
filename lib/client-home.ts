import { isOrganizerItem, type LetterPhase } from "@/lib/engagement";
import { clientOwes, type RequestThread } from "@/lib/request-thread";
import { returnDeliveryMessage } from "@/lib/return-delivery";
import type { Readiness } from "@/lib/return-readiness";
import { engagementHasTaxReturn, engagementLabel, stageIndex, type Stage } from "@/lib/return-workflow";
import { applyDocumentOverrides, documentRequests, documentsForId, documentsForIds, scopeHousehold, type CatalogLists, type DocumentOverrides, type DocumentRequest, type SeasonStage } from "@/lib/season";
import { poaKind, poaPartyLabel, requiredPoaParties, signedKind } from "@/lib/intake-forms";
import type { IntakeAnswers } from "@/lib/filing-needs";
import { emptyIntake } from "@/lib/filing-needs";
import type { StatusTone } from "@/lib/status-tone";
import type {
  DocumentKind,
  DocumentRecord,
  EfileAuthorization,
  FilingRecord,
  Invoice,
  Message,
  Profile,
  RequestState,
  ServiceLine,
  SignatureRecord,
  TaxpayerType,
} from "@/lib/types";
import { isTaxpayerType, taxFormFor, taxpayerTypeLabel } from "@/lib/types";
import { signerLabel } from "@/lib/next-action";

export const clientStages = ["getting_started", "sign_agreement", "upload_documents", "payment", "preparation", "review_sign", "completed"] as const;
export type ClientStage = (typeof clientStages)[number];

export const requirementStatuses = ["needed", "uploaded", "under_review", "accepted", "correction", "not_applicable"] as const;
export type RequirementStatus = (typeof requirementStatuses)[number];

export type LetterSnapshot = LetterPhase;

export type ClientAction = {
  id: string;
  title: string;
  detail: string;
  href: string;
  label: string;
};

export type RequirementCardModel = {
  id: string;
  title: string;
  detail: string;
  status: RequirementStatus;
  required: boolean;
  correction: string | null;
  files: DocumentRecord[];
  kind: DocumentKind | null;
  upload: { kind: DocumentKind; title: string; returnId: string } | null;
  respond: { profileId: string; latestId: string } | null;
  allowUnavailable: boolean;
  anchors: string[];
};

const reviewFiling = new Set<FilingRecord["status"]>(["draft", "changes", "signature", "transmitted", "rejected"]);

export function clientStageLabel(stage: ClientStage): string {
  switch (stage) {
    case "getting_started":
      return "Getting started";
    case "sign_agreement":
      return "Intake forms";
    case "upload_documents":
      return "Upload documents";
    case "payment":
      return "Payment";
    case "preparation":
      return "Tax preparation";
    case "review_sign":
      return "Review & sign";
    case "completed":
      return "Filed & complete";
    default: {
      const exhaustive: never = stage;
      return exhaustive;
    }
  }
}

export function clientStageDetail(stage: ClientStage, signed = false): string {
  switch (stage) {
    case "getting_started":
      return "This return is opening. Your name, address, and taxpayer ID need to be on file before the firm can prepare it.";
    case "sign_agreement":
      return "Complete the intake forms before you upload documents. Sign the engagement letter when the firm sends it.";
    case "upload_documents":
      return "The intake forms are in. Send the records for this return, or tell the firm when you do not have one.";
    case "payment":
      return "The firm sent an invoice. Pay it on the secure invoice page or from the invoice email. This portal does not charge a card.";
    case "preparation":
      return "The firm is preparing this return. You will hear from them if they need anything else.";
    case "review_sign":
      return signed
        ? "You approved this return. The firm can e-file this version. That signature is not the IRS receipt."
        : "Open the finished return, review it, and sign it in the portal. A signature here lets the firm e-file it. It is not the IRS receipt.";
    case "completed":
      return "This return is filed. The firm keeps the record, and a new year is a separate return.";
    default: {
      const exhaustive: never = stage;
      return exhaustive;
    }
  }
}

export function returnVersionSigned(
  authorizations: { returnId: string; returnVersion: number; status: "needed" | "signed" }[],
  returnId: string,
  returnVersion: number,
) {
  const current = authorizations.filter((item) => item.returnId === returnId && item.returnVersion === returnVersion);
  return current.length > 0 && current.every((item) => item.status === "signed");
}

export function deriveClientStage(input: {
  returnStage: Stage | null;
  filings: FilingRecord[];
  season: SeasonStage | null;
}): ClientStage {
  const allAccepted = input.filings.length > 0 && input.filings.every((filing) => filing.status === "accepted");
  const reviewOpen = input.filings.some((filing) => reviewFiling.has(filing.status));
  const stage = input.returnStage;
  if (allAccepted) return "completed";
  if (stage === "delivery" || stage === "renewal") return reviewOpen ? "review_sign" : "completed";
  if (stage === "review" || stage === "approval" || stage === "filing") return "review_sign";
  if (stage === "preparation") return reviewOpen ? "review_sign" : "preparation";
  if (input.season === "ready") return "preparation";
  if (input.season === "letter") return "sign_agreement";
  if (input.season === "documents") return "upload_documents";
  return "getting_started";
}

export type ClientStepReadiness = {
  id: ClientStage;
  readiness: Readiness;
  label?: string;
};

function reached(stage: Stage | null, target: Stage): boolean {
  if (!stage || stage === "canceled") return false;
  const index = stageIndex(stage);
  const goal = stageIndex(target);
  return index >= 0 && goal >= 0 && index >= goal;
}

function paymentReadiness(status: Invoice["status"] | null, due: boolean): Readiness {
  switch (status) {
    case "paid":
    case "waived":
      return "complete";
    case "sent":
      return "in_progress";
    case "draft":
      return "needs_attention";
    case null:
      return due ? "needs_attention" : "not_started";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export type ClientProgress = { steps: ClientStepReadiness[]; focus: ClientStage };

export function clientProgress(input: {
  returnStage: Stage | null;
  filings: FilingRecord[];
  season: SeasonStage | null;
  invoiceStatus: Invoice["status"] | null;
  signed?: boolean;
  taxReturn?: boolean;
}): ClientProgress {
  const season = input.season;
  const stage = input.returnStage;
  const started = season === "letter" || season === "documents" || season === "ready" || reached(stage, "documents");
  const intakeDone = season === "documents" || season === "ready" || reached(stage, "preparation");
  const docsDone = season === "ready" || reached(stage, "preparation");
  const reviewOpen = input.filings.some((filing) => reviewFiling.has(filing.status));
  const rejected = input.filings.some((filing) => filing.status === "rejected" || filing.status === "changes");
  const allAccepted = input.filings.length > 0 && input.filings.every((filing) => filing.status === "accepted");
  const filed = ((stage === "delivery" || stage === "renewal") && !reviewOpen) || (allAccepted && !reviewOpen);
  const approved = input.signed === true && !rejected;
  const waitingOnSignature = !filed && !approved && (rejected || stage === "review" || reached(stage, "approval") || reviewOpen);
  const inService = stage === "renewal" || stage === "delivery";
  const steps: ClientStepReadiness[] = input.taxReturn === false
    ? [
        { id: "getting_started", readiness: started ? "complete" : season === "profile" || season === "scope" || stage === "lead" || stage === "onboarding" ? "in_progress" : "not_started" },
        { id: "sign_agreement", label: "Agreement", readiness: intakeDone ? "complete" : season === "letter" ? "in_progress" : "not_started" },
        { id: "upload_documents", readiness: docsDone ? "complete" : season === "documents" ? "in_progress" : "not_started" },
        { id: "payment", readiness: paymentReadiness(input.invoiceStatus, intakeDone) },
        { id: "completed", label: "In service", readiness: inService ? "complete" : "not_started" },
      ]
    : [
        { id: "getting_started", readiness: started ? "complete" : season === "profile" || season === "scope" || stage === "lead" || stage === "onboarding" ? "in_progress" : "not_started" },
        { id: "sign_agreement", readiness: intakeDone ? "complete" : season === "letter" ? "in_progress" : "not_started" },
        { id: "upload_documents", readiness: docsDone ? "complete" : season === "documents" ? "in_progress" : "not_started" },
        { id: "payment", readiness: paymentReadiness(input.invoiceStatus, intakeDone) },
        { id: "preparation", readiness: reached(stage, "review") || filed ? "complete" : stage === "preparation" ? "in_progress" : "not_started" },
        { id: "review_sign", readiness: filed || approved ? "complete" : waitingOnSignature ? "needs_attention" : "not_started" },
        { id: "completed", readiness: filed ? "complete" : "not_started" },
      ];
  const focus: ClientStage = input.taxReturn === false
    ? (inService ? "completed" : steps.find((step) => step.readiness !== "complete" && step.id !== "completed")?.id ?? "getting_started")
    : filed
    ? "completed"
    : waitingOnSignature
      ? "review_sign"
      : approved
        ? "completed"
        : stage === "preparation"
          ? "preparation"
          : steps.find((step) => step.readiness !== "complete" && step.id !== "completed")?.id ?? "getting_started";
  return { steps, focus };
}

export function clientFirstName(name: string): string {
  const first = name.trim().split(/\s+/)[0];
  return first || "there";
}

export function pickReturn<T extends { taxYear: number; stage: Stage; archivedAt: string | null }>(returns: T[]): T | null {
  if (returns.length === 0) return null;
  return [...returns].sort((left, right) => {
    const rank = (item: T) => (item.archivedAt || item.stage === "renewal" || item.stage === "canceled" ? 1 : 0);
    return rank(left) - rank(right) || right.taxYear - left.taxYear;
  })[0];
}

export function firmRequestedPoa(messages: Message[]): boolean {
  return messages.some((message) => {
    if (message.kind === "note" || message.authorRole !== "staff") return false;
    return /form\s*2848|power of attorney/i.test(message.body);
  });
}

export function showPoa(messages: Message[], signatures: SignatureRecord[]): boolean {
  return signatures.some((signature) => signature.kind === "poa") || firmRequestedPoa(messages);
}

export function unreadFromStaff(messages: Message[]): number {
  return messages.filter((message) => message.kind === "message" && message.authorRole === "staff" && message.delivery !== "seen").length;
}

export function visibleActivity(messages: Message[], limit = 8): Message[] {
  return messages
    .filter((message) => message.kind !== "note")
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .slice(0, limit);
}

function letterOutstanding(letter: LetterSnapshot | null, signatures: SignatureRecord[]): ClientAction | null {
  if (signatures.some((signature) => signature.kind === "engagement")) return null;
  switch (letter) {
    case null:
    case "unsigned":
    case "signed":
      return null;
    case "sent":
      return {
        id: "engagement",
        title: "Open your engagement letter",
        detail: "The firm sent it. Open it to review and sign. Preparation starts after you sign.",
        href: "/portal/documents",
        label: "Open",
      };
    case "opened":
      return {
        id: "engagement",
        title: "Finish signing your engagement letter",
        detail: "You opened it. Sign it so preparation can start.",
        href: "/portal/documents",
        label: "Open",
      };
    case "declined":
      return {
        id: "engagement",
        title: "The engagement letter was declined",
        detail: "Ask the firm to send a new copy.",
        href: "/portal/documents",
        label: "Open",
      };
    default: {
      const exhaustive: never = letter;
      return exhaustive;
    }
  }
}

function payLink(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    if (url.hostname !== "connect.intuit.com" && !url.hostname.endsWith(".intuit.com")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function shortRequestTitle(body: string): string {
  const organizer = /^Organizer: ([^.]+)\./.exec(body);
  if (organizer) return organizer[1];
  return body.length > 80 ? `${body.slice(0, 77)}…` : body;
}

export function documentsForReturn(returnId: string, documents: DocumentRecord[], messages: Message[]): DocumentRecord[] {
  const linked = new Set(messages.flatMap((message) => (message.returnId === returnId && message.documentId ? [message.documentId] : [])));
  return documents.filter((document) => document.returnId === returnId || (!document.returnId && linked.has(document.id)));
}

export function engagementName(
  item: { taxpayerType: TaxpayerType; filingTypeId?: string; services: readonly ServiceLine[] },
  catalog: { types: { id: string; label: string; form: string }[] },
): { label: string; form: string } {
  if (!engagementHasTaxReturn(item.services)) return { label: engagementLabel(item.services), form: "" };
  return returnTypeName(item, catalog);
}

export function returnTypeName(
  item: { taxpayerType: TaxpayerType; filingTypeId?: string },
  catalog: { types: { id: string; label: string; form: string }[] },
): { label: string; form: string } {
  const id = item.filingTypeId || item.taxpayerType;
  const listed = catalog.types.find((type) => type.id === id);
  return {
    label: listed?.label ?? taxpayerTypeLabel(item.taxpayerType),
    form: listed?.form ?? taxFormFor(item.taxpayerType),
  };
}

export function returnHoldsUpload(season: SeasonStage, stage: Stage): boolean {
  return season === "documents" && (stage === "lead" || stage === "onboarding" || stage === "documents");
}

export function returnClientStatus(season: SeasonStage, stage: Stage, filings: FilingRecord[]): string {
  if (stage === "canceled") return "Canceled";
  if (season === "letter" && (stage === "lead" || stage === "onboarding" || stage === "documents")) return "Intake forms";
  if (returnHoldsUpload(season, stage)) return "Documents needed";
  if (season === "ready" && (stage === "lead" || stage === "onboarding" || stage === "documents")) {
    return "Documents received";
  }
  return clientStageLabel(deriveClientStage({ returnStage: stage, filings, season }));
}

export function clientActions(input: {
  profile: Profile;
  signatures: SignatureRecord[];
  letter: LetterSnapshot | null;
  poaAsked: boolean;
  services?: readonly ServiceLine[];
  files: {
    id: string;
    label: string;
    threads: RequestThread[];
    authorizations: EfileAuthorization[];
    filings: FilingRecord[];
    invoice: Invoice | null;
    paymentUrl: string | null;
    returnVersion: number;
    returnCopy: boolean;
  }[];
}): ClientAction[] {
  const actions: ClientAction[] = [];
  if (!input.profile.name || !input.profile.address || !input.profile.taxIdLast4) {
    actions.push({
      id: "profile",
      title: "Complete your personal information",
      detail: "Your name, address, and taxpayer ID are used on the engagement and any forms we prepare.",
      href: "/portal/profile",
      label: "Open",
    });
  }
  const letter = letterOutstanding(input.letter, input.signatures);
  if (letter) actions.push(letter);
  for (const file of input.files) {
    for (const thread of file.threads) {
      const state = thread.latest.requestState;
      if (!state || !clientOwes(state)) continue;
      const replacement = state === "replacement";
      const name = shortRequestTitle(thread.root.body);
      actions.push({
        id: `request-${thread.root.id}`,
        title: replacement ? `${file.label} · Replace a document` : `${file.label} · ${name}`,
        detail: replacement ? thread.latest.body : "Upload the file, or tell us if you do not have it.",
        href: `/portal/documents?return=${file.id}#request-${thread.root.id}`,
        label: "Open",
      });
    }
    const pending = file.authorizations.filter((item) => item.returnVersion === file.returnVersion && item.status === "needed");
    if (file.returnCopy) {
      actions.push({
        id: `return-copy-${file.id}`,
        title: `${file.label} · Review and sign your return`,
        detail: returnDeliveryMessage,
        href: `/portal/documents?return=${file.id}#finished-return`,
        label: "Open",
      });
    } else if (pending.length > 0) {
      const who = pending.map((item) => signerLabel(item.signer).toLowerCase()).join(" and ");
      actions.push({
        id: `efile-${file.id}`,
        title: `${file.label} · Sign Form 8879`,
        detail: `Authorize e-file for version ${file.returnVersion} (${who}). This is separate from the engagement letter.`,
        href: `/portal/documents?return=${file.id}#finished-return`,
        label: "Open",
      });
    }
    const draft = file.filings.find((filing) => filing.status === "draft" || filing.status === "changes");
    if (draft && !file.returnCopy) {
      actions.push({
        id: `filing-${draft.id}`,
        title: draft.status === "changes" ? `${file.label} · Review the updated return` : `${file.label} · Review your draft return`,
        detail: draft.note || "Tell the firm what to change before you authorize e-file.",
        href: "/portal/messages",
        label: "Open",
      });
    }
    if (file.invoice?.status === "sent") {
      const paymentUrl = payLink(file.paymentUrl);
      actions.push({
        id: `invoice-${file.id}`,
        title: `${file.label} · Pay invoice`,
        detail: paymentUrl
          ? "Pay on the secure invoice page. This portal does not charge a card."
          : "The firm emailed this invoice. Pay from that email. This portal does not charge a card.",
        href: paymentUrl ?? "/portal#invoice",
        label: paymentUrl ? "Pay" : "Open",
      });
    }
  }
  for (const party of requiredPoaParties(input.profile, input.services)) {
    if (signedKind(input.signatures, poaKind(party))) continue;
    actions.push({
      id: party === "taxpayer" ? "poa" : `poa-${party}`,
      title: party === "taxpayer" ? "Sign Form 2848" : `Sign Form 2848 · ${poaPartyLabel(party)}`,
      detail: "A drawn signature does not file this form with the IRS. The firm submits it separately.",
      href: party === "taxpayer" ? "/portal/poa#poa" : `/portal/poa#poa-${party}`,
      label: "Open",
    });
  }
  if (!signedKind(input.signatures, "bank")) {
    actions.push({
      id: "bank",
      title: "Sign the credit and bank authorization",
      detail: "Tell us how a refund or a balance due should be handled.",
      href: "/portal/signatures#bank",
      label: "Open",
    });
  }
  return actions;
}

export function requirementStatusLabel(status: RequirementStatus): string {
  switch (status) {
    case "needed":
      return "Needed";
    case "uploaded":
      return "Uploaded";
    case "under_review":
      return "Under review";
    case "accepted":
      return "Accepted";
    case "correction":
      return "Correction requested";
    case "not_applicable":
      return "Not applicable";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function requirementTone(status: RequirementStatus): StatusTone {
  switch (status) {
    case "needed":
    case "correction":
      return "warning";
    case "uploaded":
      return "info";
    case "under_review":
      return "attention";
    case "accepted":
      return "success";
    case "not_applicable":
      return "neutral";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function statusFromRequest(state: RequestState): RequirementStatus {
  switch (state) {
    case "open":
      return "needed";
    case "responded":
    case "unavailable":
      return "under_review";
    case "replacement":
      return "correction";
    case "accepted":
      return "accepted";
    case "waived":
      return "not_applicable";
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

function owns(threads: RequestThread[], id: string): boolean {
  return threads.some((thread) => thread.root.documentId === id || thread.latest.documentId === id);
}

function filesFor(
  kind: DocumentKind | null,
  threads: RequestThread[],
  documents: DocumentRecord[],
  claimed: Set<string>,
  attachmentIds: Set<string>,
  includeKind = true,
  returnId?: string,
): DocumentRecord[] {
  const rows: DocumentRecord[] = [];
  const seen = new Set<string>();
  const add = (document: DocumentRecord | undefined) => {
    if (!document || seen.has(document.id)) return;
    seen.add(document.id);
    rows.push(document);
  };
  if (kind && includeKind) {
    for (const document of documents) {
      if (document.kind !== kind) continue;
      if (returnId && document.returnId !== returnId) continue;
      if (attachmentIds.has(document.id) && !owns(threads, document.id)) continue;
      if (claimed.has(document.id) && !owns(threads, document.id)) continue;
      add(document);
    }
  }
  for (const thread of threads) {
    if (thread.root.documentId) add(documents.find((document) => document.id === thread.root.documentId));
    if (thread.latest.documentId) add(documents.find((document) => document.id === thread.latest.documentId));
  }
  return rows;
}

function matchesRequest(body: string, title: string): boolean {
  return body === title || isOrganizerItem(body, title);
}

function primaryThread(threads: RequestThread[]): RequestThread | undefined {
  const owes = threads.find((thread) => thread.latest.requestState && clientOwes(thread.latest.requestState));
  if (owes) return owes;
  const review = threads.find((thread) => thread.latest.requestState === "responded" || thread.latest.requestState === "unavailable");
  if (review) return review;
  return threads[threads.length - 1];
}

function toCard(input: {
  id: string;
  title: string;
  detail: string;
  kind: DocumentKind | null;
  threads: RequestThread[];
  documents: DocumentRecord[];
  claimed: Set<string>;
  attachmentIds: Set<string>;
  profileId: string;
  includeKind?: boolean;
  required: boolean;
  returnId?: string;
}): RequirementCardModel {
  const thread = primaryThread(input.threads);
  const state = thread?.latest.requestState ?? null;
  const files = filesFor(input.kind, input.threads, input.documents, input.claimed, input.attachmentIds, input.includeKind ?? true, input.returnId);
  const status = state ? statusFromRequest(state) : files.length > 0 ? "uploaded" : "needed";
  const owes = state ? clientOwes(state) : false;
  const uploadKind = input.kind ?? "other";
  return {
    id: input.id,
    title: input.title,
    detail: input.detail,
    status,
    required: input.required,
    correction: status === "correction" ? thread?.latest.body ?? null : null,
    files,
    kind: input.kind,
    upload: !owes && status !== "not_applicable" && input.returnId ? { kind: uploadKind, title: input.title, returnId: input.returnId } : null,
    respond: owes && thread ? { profileId: input.profileId, latestId: thread.latest.id } : null,
    allowUnavailable: owes,
    anchors: input.threads.map((item) => item.root.id),
  };
}

export function requirementCards(input: {
  profile: Profile;
  documents: DocumentRecord[];
  threads: RequestThread[];
  attachmentIds?: Iterable<string>;
  intake?: IntakeAnswers;
  types?: string[];
  scope?: "all" | "standard" | "extras";
  catalog?: CatalogLists;
  returnId?: string;
  requests?: DocumentRequest[];
  overrides?: DocumentOverrides;
}): RequirementCardModel[] {
  const attachmentIds = new Set(input.attachmentIds ?? []);
  const claimed = new Set<string>();
  for (const thread of input.threads) {
    if (thread.root.documentId) claimed.add(thread.root.documentId);
    if (thread.latest.documentId) claimed.add(thread.latest.documentId);
  }
  const cards: RequirementCardModel[] = [];
  const used = new Set<string>();
  const intake = input.intake ?? emptyIntake();
  const scope = input.scope ?? "all";
  const types = input.types?.length ? input.types : [input.profile.taxpayerType];
  if (scope === "extras") {
    const standard = [...types.flatMap((type) => documentsForId(type, input.catalog)), ...(input.overrides?.added ?? [])];
    for (const request of standard) {
      for (const thread of input.threads) {
        if (matchesRequest(thread.root.body, request.title)) used.add(thread.root.id);
      }
    }
  }
  const fallback = types[0] && isTaxpayerType(types[0]) ? types[0] : input.profile.taxpayerType;
  const requests = scope === "extras" ? [] : applyDocumentOverrides(input.requests ?? scopeHousehold(
    intake.answered ? documentsForIds(types, input.catalog) : documentRequests(fallback),
    input.profile,
    intake.needs,
  ), input.overrides);
  const kindUses = new Map<DocumentKind, number>();
  for (const request of requests) kindUses.set(request.kind, (kindUses.get(request.kind) ?? 0) + 1);
  if (scope !== "extras") {
    for (const request of requests) {
      const matched = input.threads.filter((item) => matchesRequest(item.root.body, request.title));
      for (const thread of matched) used.add(thread.root.id);
      cards.push(
        toCard({
          id: matched[0]?.root.id ?? `kind-${request.kind}-${request.title}`,
          title: request.title,
          detail: request.detail,
          kind: request.kind,
          threads: matched,
          documents: input.documents,
          claimed,
          attachmentIds,
          profileId: input.profile.id,
          includeKind: (kindUses.get(request.kind) ?? 0) < 2,
          required: request.required,
          returnId: input.returnId,
        }),
      );
    }
  }
  if (scope === "standard") return cards;
  for (const thread of input.threads) {
    if (used.has(thread.root.id) || !thread.latest.requestState) continue;
    const detail = thread.latest.id !== thread.root.id && thread.latest.requestState !== "replacement" ? thread.latest.body : "";
    cards.push(
      toCard({
        id: thread.root.id,
        title: thread.root.body,
        detail,
        kind: null,
        threads: [thread],
        documents: input.documents,
        claimed,
        attachmentIds,
        profileId: input.profile.id,
        required: true,
        returnId: input.returnId,
      }),
    );
  }
  return cards;
}
