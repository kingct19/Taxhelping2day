import { describe, expect, it } from "vitest";
import { dataFormReady, emptyClientIntake, intakeFromForm, publicIntake } from "@/lib/client-intake";
import { estimateCents, defaultFeeSchedule } from "@/lib/fee-schedule";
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
});
