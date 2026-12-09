import { describe, expect, it } from "vitest";
import { emptyClientIntake } from "@/lib/client-intake";
import { dataFormIsReturning, dataWizardPlan, returnDataFormReady } from "@/lib/data-wizard";
import { parseDesk } from "@/lib/return-desk";

const profile = {
  name: "Ada Client",
  email: "ada@example.com",
  phone: "2545550100",
  address: "1 Main",
  spouseName: "",
};

describe("data form wizard", () => {
  it("starts a new individual return at about you and a returning return at what changed", () => {
    expect(dataWizardPlan({ individual: true, business: false, returning: false })).toEqual(["you", "household", "year", "review"]);
    expect(dataWizardPlan({ individual: true, business: false, returning: true })).toEqual(["changes", "you", "household", "year", "review"]);
    expect(dataWizardPlan({ individual: false, business: true, returning: false })).toEqual(["you", "business", "review"]);
  });

  it("treats saved answers or another return as a prefilled return", () => {
    expect(dataFormIsReturning(emptyClientIntake(), 0, false)).toBe(false);
    expect(dataFormIsReturning({ ...emptyClientIntake(), dob: "1980-01-02" }, 0, false)).toBe(true);
    expect(dataFormIsReturning(emptyClientIntake(), 1, false)).toBe(true);
    expect(dataFormIsReturning({ ...emptyClientIntake(), dob: "1980-01-02" }, 0, false, true)).toBe(false);
  });

  it("keeps the saved form on the return and does not mark it done until it is saved", () => {
    const saved = parseDesk({
      dataForm: { dob: "1980-01-02", filingStatus: "single" },
      dataFormSavedAt: "2026-04-01T00:00:00.000Z",
    });
    expect(saved.dataForm?.dob).toBe("1980-01-02");
    expect(saved.dataForm?.filingStatus).toBe("single");
    expect(returnDataFormReady(profile, saved, "individual")).toBe(true);
    expect(returnDataFormReady(profile, parseDesk({}), "individual")).toBe(false);
    expect(returnDataFormReady(profile, { dataForm: saved.dataForm, dataFormSavedAt: null }, "individual")).toBe(false);
  });
});
