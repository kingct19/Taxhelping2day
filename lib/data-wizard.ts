import { clientIntake, dataFormReady, publicIntake, type ClientIntake } from "@/lib/client-intake";
import type { ReturnDesk } from "@/lib/return-desk";
import type { Profile, TaxpayerType } from "@/lib/types";

export const dataWizardSteps = ["changes", "you", "household", "year", "business", "review"] as const;
export type DataWizardStep = (typeof dataWizardSteps)[number];

export function intakeHasAnswers(intake: ClientIntake): boolean {
  return Boolean(
    intake.returningClient
    || intake.dob
    || intake.filingStatus
    || intake.legalName
    || intake.occupation
    || intake.dependents.length
    || intake.owners.length,
  );
}

export function dataFormIsReturning(intake: ClientIntake, otherReturns: number, markedReturning: boolean, saved = false): boolean {
  if (saved) return false;
  return markedReturning || otherReturns > 0 || intakeHasAnswers(intake);
}

export function dataWizardPlan(input: { individual: boolean; business: boolean; returning: boolean }): DataWizardStep[] {
  const steps: DataWizardStep[] = [];
  if (input.returning) steps.push("changes");
  steps.push("you");
  if (input.individual) {
    steps.push("household");
    steps.push("year");
  }
  if (input.business) steps.push("business");
  steps.push("review");
  return steps;
}

export function dataWizardTitle(step: DataWizardStep): string {
  switch (step) {
    case "changes":
      return "What changed";
    case "you":
      return "About you";
    case "household":
      return "Household";
    case "year":
      return "This year";
    case "business":
      return "Business";
    case "review":
      return "Review";
    default: {
      const exhaustive: never = step;
      return exhaustive;
    }
  }
}

export function prefillIntake(profile: Pick<Profile, "intake">, desk: Pick<ReturnDesk, "dataForm">): ClientIntake {
  if (desk.dataForm) return publicIntake(desk.dataForm);
  return clientIntake(profile);
}

export function returnDataFormReady(
  profile: Pick<Profile, "name" | "email" | "phone" | "address" | "spouseName">,
  desk: Pick<ReturnDesk, "dataForm" | "dataFormSavedAt"> | null | undefined,
  taxpayerType: TaxpayerType,
): boolean {
  if (!desk?.dataFormSavedAt || !desk.dataForm) return false;
  return dataFormReady({
    name: profile.name,
    email: profile.email,
    phone: profile.phone,
    address: profile.address,
    spouseName: profile.spouseName,
    taxpayerType,
    filingTypes: [taxpayerType],
    intake: desk.dataForm,
  });
}
