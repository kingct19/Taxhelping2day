import { describe, expect, it } from "vitest";
import { dataFormReady, emptyClientIntake, intakeFromForm, publicIntake } from "@/lib/client-intake";
import { defaultFeeSchedule, engagementRefundCents, estimateCents, mergeQuoteLines, parseFeeSchedule, quoteLines, quoteTotal } from "@/lib/fee-schedule";
import type { Profile } from "@/lib/types";

const profile = {
  name: "Ada Client",
  email: "ada@example.com",
  phone: "2545550100",
  address: "1 Main",
  taxpayerType: "individual",
  spouseName: "Ben Client",
  filingTypes: ["individual"],
} as Pick<Profile, "name" | "email" | "phone" | "address" | "taxpayerType" | "spouseName" | "filingTypes" | "intake">;

describe("client intake", () => {
  it("keeps a saved tax ID as the last four digits", () => {
    const form = new FormData();
    form.set("dob", "1980-01-02");
    form.set("filingStatus", "mfj");
    form.set("dependentName0", "Cara Client");
    form.set("dependentTaxId0", "123456789");
    const { intake } = intakeFromForm(form, emptyClientIntake());
    expect(intake.dependents[0]?.taxIdLast4).toBe("6789");
    expect(JSON.stringify(publicIntake(intake))).not.toContain("123456789");
  });

  it("requires the data-form identity fields before the packet is complete", () => {
    expect(dataFormReady({ ...profile, intake: emptyClientIntake() })).toBe(false);
    expect(dataFormReady({ ...profile, intake: { ...emptyClientIntake(), dob: "1980-01-02", filingStatus: "mfj" } })).toBe(true);
  });

  it("keeps answers from sections the form did not include", () => {
    const current = { ...emptyClientIntake(), legalName: "Ada LLC", entityType: "smllc" as const, dob: "1980-01-02", filingStatus: "single" as const };
    const form = new FormData();
    form.set("dob", "1981-02-03");
    form.set("filingStatus", "single");
    const { intake } = intakeFromForm(form, current);
    expect(intake.dob).toBe("1981-02-03");
    expect(intake.legalName).toBe("Ada LLC");
    expect(intake.entityType).toBe("smllc");
  });

  it("asks a returning client to confirm what changed", () => {
    const intake = { ...emptyClientIntake(), dob: "1980-01-02", filingStatus: "single" as const, returningClient: true };
    expect(dataFormReady({ ...profile, spouseName: "", intake })).toBe(false);
    expect(dataFormReady({
      ...profile,
      spouseName: "",
      intake: { ...intake, returningConfirmed: true, addressCurrent: "yes", licenseMatchesSsn: "yes", dependentChanges: "no", received1095a: "no" },
    })).toBe(true);
  });
});

describe("price list estimate", () => {
  it("prices a joint return with the included W-2s and one extra schedule", () => {
    const rates = defaultFeeSchedule();
    const cents = estimateCents(rates, {
      ...emptyClientIntake(),
      filingStatus: "mfj",
      w2Count: 3,
      scheduleCount: 1,
      stateCount: 1,
    }, "individual");
    expect(cents).toBe(25000 + 40000 + 10000);
  });

  it("prices an S corporation from the entity type", () => {
    expect(estimateCents(defaultFeeSchedule(), { ...emptyClientIntake(), entityType: "s_corp" }, "business")).toBe(75000);
  });

  it("quotes bookkeeping, payroll, and planning without a tax return", () => {
    const rates = defaultFeeSchedule();
    const lines = quoteLines(rates, {
      services: ["bookkeeping", "payroll", "planning"],
      taxpayerType: "business",
      intake: emptyClientIntake(),
      bookkeepingMonths: 12,
      payrollForms: 11,
    });
    expect(lines.map((line) => line.key)).toEqual(["bookkeeping", "payroll", "planning"]);
    expect(quoteTotal(lines)).toBe(rates.bookkeepingBasic * 12 + rates.wageFilingMedium + rates.planning);
    expect(lines.some((line) => line.key === "tax_return")).toBe(false);
  });

  it("prices bookkeeping from the tier and leaves full service for staff", () => {
    const rates = defaultFeeSchedule();
    const input = { services: ["bookkeeping" as const], taxpayerType: "business" as const, intake: emptyClientIntake(), bookkeepingMonths: 3, payrollForms: 0 };
    expect(rates.bookkeepingBasic).toBe(15000);
    expect(rates.bookkeepingMid).toBe(30000);
    expect(quoteTotal(quoteLines(rates, { ...input, bookkeepingTier: "mid" }))).toBe(90000);
    expect(quoteLines(rates, { ...input, bookkeepingTier: "full" })[0]?.needsPrice).toBe(true);
  });

  it("keeps the cancellation charge from the engagement fee", () => {
    const rates = defaultFeeSchedule();
    expect(rates.engagementFee).toBe(15000);
    expect(engagementRefundCents(rates, rates.engagementFee)).toBe(13500);
    expect(engagementRefundCents(rates, 1000)).toBe(0);
    expect(parseFeeSchedule({ engagementFee: 1000, cancellationCharge: 5000 }).cancellationCharge).toBe(1000);
  });

  it("leaves a nonprofit return and a large payroll count for staff to price", () => {
    const lines = quoteLines(defaultFeeSchedule(), {
      services: ["tax_return", "payroll"],
      taxpayerType: "nonprofit",
      intake: emptyClientIntake(),
      bookkeepingMonths: 12,
      payrollForms: 80,
    });
    expect(lines.every((line) => line.needsPrice)).toBe(true);
    expect(quoteTotal(lines)).toBe(0);
  });

  it("keeps a staff price when the quote is rebuilt", () => {
    const rates = defaultFeeSchedule();
    const calculated = quoteLines(rates, {
      services: ["bookkeeping"],
      taxpayerType: "individual",
      intake: emptyClientIntake(),
      bookkeepingMonths: 12,
      payrollForms: 0,
    });
    const raised = { ...calculated[0], source: "staff" as const, unitCents: rates.bookkeepingMid, amountCents: rates.bookkeepingMid * 12 };
    const merged = mergeQuoteLines(calculated, [raised, {
      key: "lateFee",
      label: "Late fee",
      quantity: 1,
      unitCents: rates.lateFee,
      amountCents: rates.lateFee,
      source: "staff",
      needsPrice: false,
    }]);
    expect(merged.find((line) => line.key === "bookkeeping")?.amountCents).toBe(rates.bookkeepingMid * 12);
    expect(merged.find((line) => line.key === "lateFee")?.amountCents).toBe(rates.lateFee);
  });
});
