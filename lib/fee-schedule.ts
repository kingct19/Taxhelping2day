import { clientIntake, type ClientIntake, type EntityType } from "@/lib/client-intake";
import { isServiceLine, type Profile, type QuoteLine, type ServiceLine, type TaxpayerType } from "@/lib/types";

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
  bookkeepingBasic: number;
  bookkeepingMid: number;
  engagementFee: number;
  cancellationCharge: number;
  auditHourly: number;
  wageFilingSmall: number;
  wageFilingMedium: number;
  wageFilingLarge: number;
  planning: number;
  quarterlyEstimates: number;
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
  { key: "bookkeepingBasic", label: "Bookkeeping per month, basic" },
  { key: "bookkeepingMid", label: "Bookkeeping per month, mid" },
  { key: "engagementFee", label: "Engagement fee" },
  { key: "cancellationCharge", label: "Kept from the engagement fee on cancellation" },
  { key: "auditHourly", label: "Court appearances and travel per hour" },
  { key: "wageFilingSmall", label: "W-2 and 1099 filing, 1 to 10" },
  { key: "wageFilingMedium", label: "W-2 and 1099 filing, 11 to 24" },
  { key: "wageFilingLarge", label: "W-2 and 1099 filing, 25 to 50" },
  { key: "planning", label: "Tax planning" },
  { key: "quarterlyEstimates", label: "Quarterly estimates" },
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
    bookkeepingBasic: 15000,
    bookkeepingMid: 30000,
    engagementFee: 15000,
    cancellationCharge: 1500,
    auditHourly: 5000,
    wageFilingSmall: 10000,
    wageFilingMedium: 15000,
    wageFilingLarge: 20000,
    planning: 50000,
    quarterlyEstimates: 25000,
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
  next.cancellationCharge = Math.min(next.cancellationCharge, next.engagementFee);
  return next;
}

export const bookkeepingTiers = ["basic", "mid", "full"] as const;
export type BookkeepingTier = (typeof bookkeepingTiers)[number];

export function isBookkeepingTier(value: string): value is BookkeepingTier {
  return bookkeepingTiers.some((tier) => tier === value);
}

export function bookkeepingTierLabel(tier: BookkeepingTier): string {
  switch (tier) {
    case "basic":
      return "Basic";
    case "mid":
      return "Mid";
    case "full":
      return "Full service";
    default: {
      const exhaustive: never = tier;
      return exhaustive;
    }
  }
}

export function bookkeepingTierCents(rates: Pick<FeeSchedule, "bookkeepingBasic" | "bookkeepingMid">, tier: BookkeepingTier): number | null {
  switch (tier) {
    case "basic":
      return rates.bookkeepingBasic;
    case "mid":
      return rates.bookkeepingMid;
    case "full":
      return null;
    default: {
      const exhaustive: never = tier;
      return exhaustive;
    }
  }
}

export function engagementRefundCents(rates: Pick<FeeSchedule, "cancellationCharge">, paidCents: number): number {
  return Math.max(0, paidCents - Math.min(rates.cancellationCharge, paidCents));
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

export type QuoteInput = {
  services: readonly ServiceLine[];
  taxpayerType: TaxpayerType;
  intake: ClientIntake;
  bookkeepingMonths: number;
  bookkeepingTier?: BookkeepingTier;
  payrollForms: number;
};

function calculatedLine(key: string, label: string, quantity: number, unitCents: number, needsPrice = false): QuoteLine {
  return {
    key,
    label,
    quantity,
    unitCents: needsPrice ? 0 : unitCents,
    amountCents: needsPrice ? 0 : unitCents * quantity,
    source: "calculated",
    needsPrice,
  };
}

function payrollLine(rates: FeeSchedule, forms: number): QuoteLine {
  if (forms >= 1 && forms <= 10) return calculatedLine("payroll", "W-2 and 1099 filing, 1 to 10", 1, rates.wageFilingSmall);
  if (forms >= 11 && forms <= 24) return calculatedLine("payroll", "W-2 and 1099 filing, 11 to 24", 1, rates.wageFilingMedium);
  if (forms >= 25 && forms <= 50) return calculatedLine("payroll", "W-2 and 1099 filing, 25 to 50", 1, rates.wageFilingLarge);
  const label = forms > 50 ? "W-2 and 1099 filing, more than 50" : "W-2 and 1099 filing";
  return calculatedLine("payroll", label, Math.max(0, forms), 0, true);
}

export function quoteLines(rates: FeeSchedule, input: QuoteInput): QuoteLine[] {
  const services = input.services.length > 0 ? input.services : ["tax_return" as const];
  const lines: QuoteLine[] = [];
  if (services.includes("tax_return")) {
    const amount = estimateCents(rates, input.intake, input.taxpayerType);
    lines.push(amount == null
      ? calculatedLine("tax_return", input.taxpayerType === "nonprofit" ? "Form 990" : "Tax return", 1, 0, true)
      : calculatedLine("tax_return", "Tax return", 1, amount));
  }
  if (services.includes("bookkeeping")) {
    const months = input.bookkeepingMonths >= 1 && input.bookkeepingMonths <= 12 ? input.bookkeepingMonths : 12;
    const tier = input.bookkeepingTier ?? "basic";
    const monthly = bookkeepingTierCents(rates, tier);
    lines.push(calculatedLine("bookkeeping", `Bookkeeping, ${bookkeepingTierLabel(tier).toLowerCase()}, ${months} months`, months, monthly ?? 0, monthly === null));
  }
  if (services.includes("payroll")) lines.push(payrollLine(rates, input.payrollForms));
  if (services.includes("planning")) lines.push(calculatedLine("planning", "Tax planning", 1, rates.planning));
  if (services.includes("estimates")) lines.push(calculatedLine("estimates", "Quarterly estimates", 1, rates.quarterlyEstimates));
  return lines;
}

export function mergeQuoteLines(calculated: QuoteLine[], existing: QuoteLine[]): QuoteLine[] {
  const staff = new Map(existing.filter((line) => line.source === "staff").map((line) => [line.key, line]));
  const keys = new Set(calculated.map((line) => line.key));
  const extras = existing.filter((line) => line.source === "staff" && !keys.has(line.key));
  return [...calculated.map((line) => staff.get(line.key) ?? line), ...extras];
}

export function quoteTotal(lines: QuoteLine[]): number {
  return lines.reduce((sum, line) => sum + (line.needsPrice ? 0 : line.amountCents), 0);
}

export function billedKeys(lines: QuoteLine[], services: readonly ServiceLine[]): string[] {
  if (lines.length > 0) return lines.map((line) => line.key);
  if (services.includes("tax_return") || services.length === 0) return ["tax_return"];
  return services.filter((service) => service !== "tax_return");
}

export function quoteApprovalBlock(
  lines: QuoteLine[],
  covered: readonly ServiceLine[] | null,
  letterSigned: boolean,
): string | null {
  if (lines.some((line) => line.needsPrice)) return "Set a price on every line before sending the invoice.";
  if (!letterSigned) return "The engagement letter has to be signed before this invoice is sent.";
  const snapshot = covered ?? ["tax_return" as const];
  const missing = lines
    .map((line) => line.key)
    .filter((key): key is ServiceLine => isServiceLine(key) && !snapshot.includes(key));
  if (missing.length > 0) return "A signed letter has to list the new services before this invoice is sent.";
  return null;
}
