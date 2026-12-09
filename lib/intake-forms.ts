import { dataFormReady as intakeRecordReady } from "@/lib/client-intake";
import type { LetterPhase } from "@/lib/engagement";
import type { Profile, SignatureKind, SignatureRecord } from "@/lib/types";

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

export function requiredPoaParties(profile: Pick<Profile, "spouseName" | "taxpayerType">): PoaParty[] {
  const parties: PoaParty[] = ["taxpayer"];
  if (profile.spouseName.trim()) parties.push("spouse");
  if (profile.taxpayerType === "business") parties.push("business");
  return parties;
}

export function dataFormReady(profile: Pick<Profile, "name" | "email" | "phone" | "address" | "taxpayerType" | "spouseName" | "filingTypes" | "intake">): boolean {
  return intakeRecordReady(profile);
}

export function signedKind(signatures: SignatureRecord[], kind: SignatureKind): SignatureRecord | null {
  return signatures.find((item) => item.kind === kind) ?? null;
}

export type IntakeGap = "Data form" | "Credit and bank authorization" | "Engagement letter" | "Taxpayer power of attorney" | "Spouse power of attorney" | "LLC power of attorney";

export function intakeGaps(
  profile: Pick<Profile, "name" | "email" | "phone" | "address" | "spouseName" | "taxpayerType" | "filingTypes" | "intake">,
  signatures: SignatureRecord[],
  letter?: LetterPhase,
  dataReady?: boolean,
): IntakeGap[] {
  const gaps: IntakeGap[] = [];
  if (!(dataReady ?? dataFormReady(profile))) gaps.push("Data form");
  if (!signedKind(signatures, "bank")) gaps.push("Credit and bank authorization");
  const letterSigned = Boolean(signedKind(signatures, "engagement") || letter === "signed");
  if (!letterSigned) gaps.push("Engagement letter");
  for (const party of requiredPoaParties(profile)) {
    if (!signedKind(signatures, poaKind(party))) gaps.push(poaPartyLabel(party) as IntakeGap);
  }
  return gaps;
}

export function intakeFormsComplete(
  profile: Pick<Profile, "name" | "email" | "phone" | "address" | "spouseName" | "taxpayerType" | "filingTypes" | "intake">,
  signatures: SignatureRecord[],
  letter?: LetterPhase,
  dataReady?: boolean,
): boolean {
  return intakeGaps(profile, signatures, letter, dataReady).length === 0;
}

export function intakeFormGap(
  profile: Pick<Profile, "name" | "email" | "phone" | "address" | "spouseName" | "taxpayerType" | "filingTypes" | "intake">,
  signatures: SignatureRecord[],
  letter?: LetterPhase,
  dataReady?: boolean,
): string | null {
  const [gap] = intakeGaps(profile, signatures, letter, dataReady);
  if (!gap) return null;
  return `Finish the ${gap.toLowerCase()} before preparation.`;
}
