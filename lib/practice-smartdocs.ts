import { filesJointly, type Household } from "@/lib/client-intake";

export const bothPartyDocuments = [
  { kind: "engagement", name: "Engagement letter", clientRole: "Client", firmRole: "Tax Accountant", file: "tax-client-engagement.pdf" },
  { kind: "engagement_business", name: "Business engagement letter", clientRole: "Business Owner", firmRole: "Tax Accountant", file: "business-engagement.pdf" },
  { kind: "payment", name: "Payment authorization", clientRole: "Client", firmRole: "Firm", file: "payment-authorization.pdf" },
  { kind: "poa", name: "Form 2848, taxpayer", clientRole: "Taxpayer", firmRole: "Representative", file: "f2848-personal.pdf" },
  { kind: "poa_spouse", name: "Form 2848, spouse", clientRole: "Spouse", firmRole: "Representative", file: "f2848-personal.pdf" },
  { kind: "poa_business", name: "Form 2848, business", clientRole: "Taxpayer", firmRole: "Representative", file: "f2848-business.pdf" },
] as const;

export type BothPartyKind = (typeof bothPartyDocuments)[number]["kind"];

export function bothPartyDocument(kind: string | null | undefined) {
  return bothPartyDocuments.find((document) => document.kind === kind) ?? null;
}

export function isBothPartyKind(kind: string | null | undefined): kind is BothPartyKind {
  return bothPartyDocument(kind) !== null;
}

export const firmSignatureDocuments = bothPartyDocuments.filter(
  (document): document is Exclude<(typeof bothPartyDocuments)[number], { kind: "payment" }> => document.kind !== "payment",
);

export type FirmSignatureKind = (typeof firmSignatureDocuments)[number]["kind"];

export function isFirmSignatureKind(kind: string | null | undefined): kind is FirmSignatureKind {
  return firmSignatureDocuments.some((document) => document.kind === kind);
}

export function documentApplies(kind: string | null | undefined, client: { taxpayerType: string } & Household): boolean {
  if (!isBothPartyKind(kind)) return Boolean(kind);
  const spouse = filesJointly(client);
  const business = client.taxpayerType === "business" || client.taxpayerType === "nonprofit";
  switch (kind) {
    case "payment":
      return true;
    case "engagement":
    case "poa":
      return !business;
    case "poa_spouse":
      return !business && spouse;
    case "engagement_business":
    case "poa_business":
      return business;
    default: {
      const exhaustive: never = kind;
      return exhaustive;
    }
  }
}
