import { describe, expect, it } from "vitest";
import { filesJointly } from "@/lib/client-intake";
import { documentApplies } from "@/lib/practice-smartdocs";

describe("spouse requirements", () => {
  it("follow the filing status once the client picks one", () => {
    expect(filesJointly({ spouseName: "Sam", intake: { filingStatus: "mfs" } })).toBe(false);
    expect(filesJointly({ spouseName: "", intake: { filingStatus: "mfj" } })).toBe(true);
  });

  it("fall back to a spouse on file before the data form is answered", () => {
    expect(filesJointly({ spouseName: "Sam", intake: { filingStatus: "" } })).toBe(true);
    expect(filesJointly({ spouseName: "" })).toBe(false);
  });

  it("skip the spouse's Form 2848 when filing separately", () => {
    expect(documentApplies("poa_spouse", { taxpayerType: "individual", spouseName: "Sam", intake: { filingStatus: "mfs" } })).toBe(false);
    expect(documentApplies("poa_spouse", { taxpayerType: "individual", spouseName: "Sam", intake: { filingStatus: "mfj" } })).toBe(true);
  });
});
