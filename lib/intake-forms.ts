import { dataFormReady as intakeRecordReady } from "@/lib/client-intake";
import type { LetterPhase } from "@/lib/engagement";
import { isBusinessFilingType } from "@/lib/letter-services";
import { serviceLines, type Profile, type ServiceLine, type SignatureKind, type SignatureRecord } from "@/lib/types";

export const poaParties = ["taxpayer", "spouse", "business"] as const;
export type PoaParty = (typeof poaParties)[number];

export const bankMethods = ["direct_deposit", "paper_check", "balance_draft"] as const;
export type BankMethod = (typeof bankMethods)[number];

export function isBankMethod(value: string): value is BankMethod {
  return bankMethods.some((method) => method === value);
}

export function poaKind(party: PoaParty): SignatureKind {
  switch (party) {
    case "taxpayer":
      return "poa";
    case "spouse":
      return "poa_spouse";
    case "business":
      return "poa_business";
    default: {
      const exhaustive: never = party;
      return exhaustive;
    }
  }
}

export function poaPartyLabel(party: PoaParty): string {
  switch (party) {
    case "taxpayer":
      return "Taxpayer power of attorney";
    case "spouse":
      return "Spouse power of attorney";
    case "business":
      return "LLC power of attorney";
    default: {
      const exhaustive: never = party;
      return exhaustive;
    }
  }
}

export function clientServiceLines(files: readonly { services: readonly ServiceLine[] }[]): ServiceLine[] {
  const chosen = new Set<ServiceLine>();
  for (const file of files) {
    for (const line of file.services.length ? file.services : (["tax_return"] as const)) chosen.add(line);
  }
  return serviceLines.filter((line) => chosen.has(line));
}

export function needsPoa(lines: readonly ServiceLine[]): boolean {
  return lines.length === 0 || lines.includes("tax_return");
}

export function requiredPoaParties(profile: Pick<Profile, "spouseName" | "taxpayerType" | "filingTypes">, lines: readonly ServiceLine[] = []): PoaParty[] {
  if (!needsPoa(lines)) return [];
  const parties: PoaParty[] = ["taxpayer"];
  if (profile.spouseName.trim()) parties.push("spouse");
  if (profile.taxpayerType === "business" || profile.filingTypes?.some(isBusinessFilingType)) parties.push("business");
  return parties;
}

export type IntakeForm = "data" | "bank" | "engagement" | PoaParty;

export function requiredForms(lines: readonly ServiceLine[], profile: Pick<Profile, "spouseName" | "taxpayerType" | "filingTypes">): IntakeForm[] {
  return ["data", "bank", "engagement", ...requiredPoaParties(profile, lines)];
}

export function intakeFormLabel(form: IntakeForm): IntakeGap {
  switch (form) {
    case "data":
      return "Data form";
    case "bank":
      return "Credit and bank authorization";
    case "engagement":
      return "Engagement letter";
    case "taxpayer":
      return "Taxpayer power of attorney";
    case "spouse":
      return "Spouse power of attorney";
    case "business":
      return "LLC power of attorney";
    default: {
      const exhaustive: never = form;
      return exhaustive;
    }
  }
}

export function dataFormReady(profile: Pick<Profile, "name" | "email" | "phone" | "address" | "taxpayerType" | "spouseName" | "filingTypes" | "intake">): boolean {
  return intakeRecordReady(profile);
}

export function signedKind(signatures: SignatureRecord[], kind: SignatureKind): SignatureRecord | null {
  return signatures.find((item) => item.kind === kind) ?? null;
}

export type IntakeGap = "Data form" | "Credit and bank authorization" | "Engagement letter" | "Taxpayer power of attorney" | "Spouse power of attorney" | "LLC power of attorney";

function formDone(form: IntakeForm, signatures: SignatureRecord[], letter: LetterPhase | undefined, dataReady: boolean): boolean {
  switch (form) {
    case "data":
      return dataReady;
    case "bank":
      return Boolean(signedKind(signatures, "bank"));
    case "engagement":
      return Boolean(signedKind(signatures, "engagement") || letter === "signed");
    case "taxpayer":
    case "spouse":
    case "business":
      return Boolean(signedKind(signatures, poaKind(form)));
    default: {
      const exhaustive: never = form;
      return exhaustive;
    }
  }
}

export function intakeGaps(
  profile: Pick<Profile, "name" | "email" | "phone" | "address" | "spouseName" | "taxpayerType" | "filingTypes" | "intake">,
  signatures: SignatureRecord[],
  letter?: LetterPhase,
  dataReady?: boolean,
  lines: readonly ServiceLine[] = [],
): IntakeGap[] {
  const ready = dataReady ?? dataFormReady(profile);
  return requiredForms(lines, profile).filter((form) => !formDone(form, signatures, letter, ready)).map(intakeFormLabel);
}

export function intakeFormsComplete(
  profile: Pick<Profile, "name" | "email" | "phone" | "address" | "spouseName" | "taxpayerType" | "filingTypes" | "intake">,
  signatures: SignatureRecord[],
  letter?: LetterPhase,
  dataReady?: boolean,
  lines: readonly ServiceLine[] = [],
): boolean {
  return intakeGaps(profile, signatures, letter, dataReady, lines).length === 0;
}

export function intakeFormGap(
  profile: Pick<Profile, "name" | "email" | "phone" | "address" | "spouseName" | "taxpayerType" | "filingTypes" | "intake">,
  signatures: SignatureRecord[],
  letter?: LetterPhase,
  dataReady?: boolean,
  lines: readonly ServiceLine[] = [],
): string | null {
  const [gap] = intakeGaps(profile, signatures, letter, dataReady, lines);
  if (!gap) return null;
  return `Finish the ${gap.toLowerCase()} before preparation.`;
}
