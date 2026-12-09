import { clientIntake, type ClientIntake, type EntityType } from "@/lib/client-intake";
import type { Profile, TaxpayerType } from "@/lib/types";

export type FeeSchedule = {
  single1040: number;
  joint1040: number;
  extraW2: number;
  schedule: number;
  extraSchedule: number;
  form1065: number;
  form1041: number;
  form1120s: number;
  form1120: number;
  complexity: number;
  state: number;
  extension: number;
  itinRenewal: number;
  itinApplication: number;
  entityFormation: number;
  lateFee: number;
  returnedCheck: number;
  storageMonthly: number;
  bookkeepingLow: number;
  bookkeepingHigh: number;
  auditHourly: number;
  wageFilingSmall: number;
  wageFilingMedium: number;
  wageFilingLarge: number;
};

export const feeRateLabels: { key: keyof FeeSchedule; label: string }[] = [
  { key: "single1040", label: "1040 single" },
  { key: "joint1040", label: "1040 joint" },
  { key: "extraW2", label: "Each extra W-2" },
  { key: "schedule", label: "First Schedule B, C, D, E, or F" },
  { key: "extraSchedule", label: "Each extra schedule" },
  { key: "form1065", label: "Partnership, Form 1065" },
  { key: "form1041", label: "Trust and estate, Form 1041" },
  { key: "form1120s", label: "S corporation, Form 1120-S" },
  { key: "form1120", label: "C corporation, Form 1120" },
  { key: "complexity", label: "Complexity, starting amount" },
  { key: "state", label: "Each state return" },
  { key: "extension", label: "Extension" },
  { key: "itinRenewal", label: "ITIN renewal" },
  { key: "itinApplication", label: "ITIN application" },
  { key: "entityFormation", label: "Entity formation, starting amount" },
  { key: "lateFee", label: "Late fee after 30 days" },
  { key: "returnedCheck", label: "Returned check" },
  { key: "storageMonthly", label: "File storage per month" },
  { key: "bookkeepingLow", label: "Bookkeeping per month, low" },
  { key: "bookkeepingHigh", label: "Bookkeeping per month, high" },
  { key: "auditHourly", label: "Audit representation per hour" },
  { key: "wageFilingSmall", label: "W-2 and 1099 filing, 1 to 10" },
  { key: "wageFilingMedium", label: "W-2 and 1099 filing, 11 to 24" },
  { key: "wageFilingLarge", label: "W-2 and 1099 filing, 25 to 50" },
];

export function defaultFeeSchedule(): FeeSchedule {
  return {
    single1040: 15000,
    joint1040: 25000,
    extraW2: 2500,
    schedule: 40000,
    extraSchedule: 10000,
    form1065: 50000,
    form1041: 70000,
    form1120s: 75000,
    form1120: 100000,
    complexity: 5000,
    state: 10000,
    extension: 10000,
    itinRenewal: 5000,
    itinApplication: 10000,
    entityFormation: 10000,
    lateFee: 2500,
    returnedCheck: 5000,
    storageMonthly: 1000,
    bookkeepingLow: 30000,
    bookkeepingHigh: 120000,
    auditHourly: 5000,
    wageFilingSmall: 10000,
    wageFilingMedium: 15000,
    wageFilingLarge: 20000,
  };
}

function cents(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 100_000_000) return fallback;
  return value;
}

export function parseFeeSchedule(value: unknown): FeeSchedule {
  const fallback = defaultFeeSchedule();
  if (!value || typeof value !== "object") return fallback;
  const row = value as Partial<FeeSchedule>;
  const next = { ...fallback };
  for (const field of feeRateLabels) {
    next[field.key] = cents(row[field.key], fallback[field.key]);
  }
  return next;
}

function entityFee(entity: EntityType, rates: FeeSchedule): number {
  switch (entity) {
    case "sole_prop":
    case "smllc":
      return rates.single1040 + rates.schedule;
    case "partnership":
    case "llp":
    case "mmllc":
      return rates.form1065;
    case "s_corp":
      return rates.form1120s;
    case "c_corp":
      return rates.form1120;
    default: {
      const exhaustive: never = entity;
      return exhaustive;
    }
  }
}

export function estimateCents(rates: FeeSchedule, intake: ClientIntake, taxpayerType: TaxpayerType): number | null {
  if (taxpayerType === "business") {
    if (!intake.entityType) return null;
    const base = entityFee(intake.entityType, rates);
    const states = intake.stateCount * rates.state;
    return base + states;
  }
  if (taxpayerType === "nonprofit") return null;
  if (!intake.filingStatus) return null;
  const base = intake.filingStatus === "mfj" ? rates.joint1040 : rates.single1040;
  const includedW2 = intake.filingStatus === "mfj" ? 3 : 2;
  const extraW2 = Math.max(0, intake.w2Count - includedW2) * rates.extraW2;
  const schedules = intake.scheduleCount <= 0 ? 0 : rates.schedule + Math.max(0, intake.scheduleCount - 1) * rates.extraSchedule;
  return base + extraW2 + schedules + intake.stateCount * rates.state;
}

export function estimateForProfile(rates: FeeSchedule, profile: Pick<Profile, "taxpayerType" | "intake">): number | null {
  return estimateCents(rates, clientIntake(profile), profile.taxpayerType);
}
