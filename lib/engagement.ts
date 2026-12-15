import { returnDataFormReady } from "@/lib/data-wizard";
import { intakeFormGap } from "@/lib/intake-forms";
import type { CatalogLists, SeasonStage } from "@/lib/season";
import { applyDocumentOverrides, documentRequests, documentsForId, scopeHousehold, serviceDocumentRequests } from "@/lib/season";
import type { ReturnDesk } from "@/lib/return-desk";
import type { TeamReturn, Workflow } from "@/lib/return-workflow";
import { engagementHasTaxReturn, nextEngagementStage, sendBackTarget } from "@/lib/return-workflow";
import type { RequestThread } from "@/lib/request-thread";
import { isTaxpayerType, type EfileAuthorization, type FilingRecord, type Invoice, type Profile, type ServiceLine, type SignatureRecord } from "@/lib/types";

export const letterPhases = ["unsigned", "sent", "opened", "signed", "declined"] as const;
export type LetterPhase = (typeof letterPhases)[number];

export type GateInput = {
  workflow: TeamReturn;
  profile: Profile;
  signatures: SignatureRecord[];
  threads: RequestThread[];
  authorizations: EfileAuthorization[];
  invoice: Invoice | null;
  filings: FilingRecord[];
  note?: string;
  catalog?: CatalogLists;
  letter?: LetterPhase;
};

export function organizerBody(title: string, detail: string): string {
  return `Organizer: ${title}. ${detail}`.slice(0, 1000);
}

export function isOrganizerItem(body: string, title: string): boolean {
  return body === title || body.startsWith(`Organizer: ${title}.`);
}

export type RequestDesk = Pick<ReturnDesk, "intakeAnswered" | "filingNeeds"> & Partial<Pick<ReturnDesk, "documentOverrides">>;

export function requestsFor(
  type: string,
  desk?: RequestDesk,
  catalog?: CatalogLists,
  profile?: Pick<Profile, "taxpayerType" | "spouseName" | "intake">,
  services?: readonly ServiceLine[],
) {
  if (services && services.length > 0 && !services.includes("tax_return")) return applyDocumentOverrides(serviceDocumentRequests(services), desk?.documentOverrides);
  const base = desk?.intakeAnswered ? documentsForId(type, catalog) : isTaxpayerType(type) ? documentRequests(type) : [];
  const scoped = scopeHousehold(base, profile ?? (isTaxpayerType(type) ? { taxpayerType: type, spouseName: "" } : null), desk?.filingNeeds ?? []);
  return applyDocumentOverrides(scoped, desk?.documentOverrides);
}

export function intakeBlocker(
  type: string,
  threads: RequestThread[],
  desk?: RequestDesk,
  until = "preparation",
  catalog?: CatalogLists,
  profile?: Pick<Profile, "taxpayerType" | "spouseName" | "intake">,
  services?: readonly ServiceLine[],
): string | null {
  const required = requestsFor(type, desk, catalog, profile, services).filter((item) => item.required);
  for (const request of required) {
    const thread = threads.find((item) => isOrganizerItem(item.root.body, request.title));
    const state = thread?.latest.requestState;
    if (state !== "accepted" && state !== "waived") {
      return `Accept or waive ${request.title} before ${until}.`;
    }
  }
  return null;
}

export function missingOrganizer(type: string, threads: RequestThread[], desk?: RequestDesk, catalog?: CatalogLists, profile?: Pick<Profile, "taxpayerType" | "spouseName" | "intake">, services?: readonly ServiceLine[]): string[] {
  return requestsFor(type, desk, catalog, profile, services)
    .filter((request) => request.required && !threads.some((thread) => isOrganizerItem(thread.root.body, request.title)))
    .map((request) => request.title);
}

export function advanceBlocker(input: GateInput): string | null {
  const { workflow, profile, signatures, threads, authorizations, invoice, filings, note } = input;
  switch (workflow.stage) {
    case "lead":
      if (!profile.name.trim() || !profile.email.includes("@")) return "The contact needs a name and email.";
      return null;
    case "onboarding":
      if (!profile.name.trim() || !profile.address.trim() || !profile.taxIdLast4) {
        return "The profile needs a name, address, and the last four of the tax ID.";
      }
      if (workflow.services.length === 0) return "Choose at least one service before collecting documents.";
      if (!engagementHasTaxReturn(workflow.services)) {
        if (!workflow.desk.serviceSavedAt) return "Save the service details before collecting documents.";
        return null;
      }
      if (!workflow.desk.intakeAnswered) return "Choose the filing type before collecting documents.";
      return null;
    case "documents": {
      const serviceOnly = !engagementHasTaxReturn(workflow.services);
      const until = serviceOnly ? "the work begins" : "preparation";
      const intake = intakeBlocker(workflow.filingTypeId || workflow.taxpayerType, threads, workflow.desk, until, input.catalog, profile, workflow.services);
      if (intake) return intake;
      const dataReady = serviceOnly ? Boolean(workflow.desk.serviceSavedAt) : returnDataFormReady(profile, workflow.desk, workflow.taxpayerType);
      const forms = intakeFormGap(profile, signatures, input.letter, dataReady, workflow.services);
      if (forms) return serviceOnly ? forms.replace("before preparation", "before the work begins") : forms;
      if (!invoice || (invoice.status !== "paid" && invoice.status !== "waived")) {
        return serviceOnly
          ? "The invoice has to be paid, or waived, before the work begins."
          : "The invoice has to be paid, or waived, before preparation.";
      }
      return null;
    }
    case "preparation":
      return null;
    case "review":
      if (!note?.trim()) return "Record the reviewer note.";
      return null;
    case "approval": {
      const version = authorizations.filter((item) => item.returnVersion === workflow.returnVersion);
      const pending = version.some((item) => item.status === "needed");
      const signed = version.some((item) => item.status === "signed");
      if (!signed || pending) return "Form 8879 for this version is not signed.";
      if (!invoice || (invoice.status !== "paid" && invoice.status !== "waived")) {
        return "The invoice has to be paid, or waived, before filing.";
      }
      return null;
    }
    case "filing":
      if (!filings.some((item) => item.status === "accepted")) return "Record an accepted filing acknowledgement before delivery.";
      return null;
    case "delivery":
      if (!invoice || (!invoice.instructions.trim() && invoice.status !== "waived")) {
        return "Add payment instructions on the invoice.";
      }
      return null;
    case "renewal":
      return nextEngagementStage(workflow.stage, workflow.services) ? null : engagementHasTaxReturn(workflow.services) ? "Open the next tax year from this file." : "Open the next year from this file.";
    case "canceled":
      return "The client cancelled this return.";
    default: {
      const exhaustive: never = workflow.stage;
      return exhaustive;
    }
  }
}

export function sendBackBlocker(stage: Workflow["stage"], filings: FilingRecord[]): string | null {
  if (!sendBackTarget(stage)) return "This stage cannot be sent back.";
  if (stage === "filing" && !filings.some((item) => item.status === "rejected")) {
    return "Record the rejection before sending the file back to preparation.";
  }
  return null;
}

export function clientStepFor(stage: Workflow["stage"], season: SeasonStage): number {
  switch (stage) {
    case "lead":
      return 0;
    case "onboarding":
      if (season === "scope" || season === "letter") return 1;
      if (season === "documents") return 2;
      if (season === "ready") return 3;
      return 0;
    case "documents":
      if (season === "letter") return 1;
      if (season === "ready") return 3;
      return 2;
    case "preparation":
    case "review":
      return 3;
    case "approval":
      return 4;
    case "filing":
      return 5;
    case "delivery":
    case "renewal":
      return 6;
    case "canceled":
      return 0;
    default: {
      const exhaustive: never = stage;
      return exhaustive;
    }
  }
}
