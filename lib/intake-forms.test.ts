import { describe, expect, it } from "vitest";
import { emptyClientIntake } from "@/lib/client-intake";
import { intakeFormGap, intakeGaps, requiredPoaParties } from "@/lib/intake-forms";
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
