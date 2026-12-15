import { describe, expect, it } from "vitest";
import { emptyClientIntake } from "@/lib/client-intake";
import { clientServiceLines, intakeFormGap, intakeGaps, requiredForms, requiredPoaParties } from "@/lib/intake-forms";
import type { Profile, SignatureRecord } from "@/lib/types";

const profile: Profile = {
  id: "profile-1",
  email: "ada@example.com",
  role: "client",
  staffRank: "staff",
  staffStatus: "active",
  name: "Ada Client",
  phone: "2545550100",
  address: "1 Main",
  city: "Hamilton",
  state: "TX",
  zip: "76531",
  taxpayerType: "individual",
  taxIdLast4: "1234",
  spouseName: "Ben Client",
  taxYears: "2025",
  intake: { ...emptyClientIntake(), dob: "1980-01-02", filingStatus: "mfj" },
  createdAt: "2026-01-01T00:00:00.000Z",
  starred: false,
  snoozedUntil: null,
  avatarPath: null,
  portalAcceptedAt: null,
};

function signature(kind: SignatureRecord["kind"]): SignatureRecord {
  return { id: kind, profileId: profile.id, kind, signedAt: "2026-02-01T00:00:00.000Z", ip: "127.0.0.1", userAgent: "test" };
}

describe("intake forms", () => {
  it("asks for a spouse and an LLC power of attorney only when they apply", () => {
    expect(requiredPoaParties({ spouseName: "", taxpayerType: "individual" })).toEqual(["taxpayer"]);
    expect(requiredPoaParties(profile)).toEqual(["taxpayer", "spouse"]);
    expect(requiredPoaParties({ spouseName: "", taxpayerType: "business" })).toEqual(["taxpayer", "business"]);
    expect(requiredPoaParties({ spouseName: "", taxpayerType: "individual", filingTypes: ["individual", "corporate"] })).toEqual(["taxpayer", "business"]);
  });

  it("keeps the engagement letter from standing in for the other intake forms", () => {
    expect(intakeGaps(profile, [signature("engagement")])).toEqual([
      "Credit and bank authorization",
      "Taxpayer power of attorney",
      "Spouse power of attorney",
    ]);
    expect(intakeFormGap(profile, [signature("engagement"), signature("bank"), signature("poa"), signature("poa_spouse")])).toBeNull();
  });
});

describe("requiredForms by service", () => {
  const single = { spouseName: "", taxpayerType: "individual" as const };
  const business = { spouseName: "", taxpayerType: "business" as const };

  it("individual tax: data form, banking form, letter, and a POA for each person", () => {
    expect(requiredForms(["tax_return"], single)).toEqual(["data", "bank", "engagement", "taxpayer"]);
    expect(requiredForms(["tax_return"], profile)).toEqual(["data", "bank", "engagement", "taxpayer", "spouse"]);
    expect(requiredForms([], profile)).toEqual(requiredForms(["tax_return"], profile));
  });

  it("business tax adds a POA for the EIN, including a business listed beside a personal return", () => {
    expect(requiredForms(["tax_return"], business)).toEqual(["data", "bank", "engagement", "taxpayer", "business"]);
    expect(requiredForms(["tax_return"], { ...single, filingTypes: ["individual", "business"] })).toContain("business");
  });

  it("bookkeeping and other non-tax work skip the POA but keep the banking form", () => {
    expect(requiredForms(["bookkeeping"], business)).toEqual(["data", "bank", "engagement"]);
    expect(requiredForms(["payroll", "planning"], profile)).toEqual(["data", "bank", "engagement"]);
    expect(requiredForms(["bookkeeping", "tax_return"], business)).toEqual(["data", "bank", "engagement", "taxpayer", "business"]);
  });

  it("intake gaps follow the service lines", () => {
    expect(intakeGaps(profile, [signature("engagement")], undefined, true, ["bookkeeping"])).toEqual(["Credit and bank authorization"]);
    expect(intakeFormGap(profile, [signature("engagement"), signature("bank")], undefined, true, ["bookkeeping"])).toBeNull();
    expect(intakeGaps(profile, [signature("engagement"), signature("bank")], undefined, false, ["bookkeeping"])).toEqual(["Data form"]);
  });

  it("merges a client's open files, treating a file with no services as a tax return", () => {
    expect(clientServiceLines([{ services: ["bookkeeping"] }, { services: ["payroll"] }])).toEqual(["bookkeeping", "payroll"]);
    expect(clientServiceLines([{ services: ["bookkeeping"] }, { services: [] }])).toEqual(["tax_return", "bookkeeping"]);
    expect(clientServiceLines([])).toEqual([]);
  });
});
