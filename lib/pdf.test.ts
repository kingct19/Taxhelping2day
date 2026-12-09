import { describe, expect, it } from "vitest";
import { extractText } from "unpdf";
import { buildSignedPdf } from "@/lib/pdf";
import type { Profile } from "@/lib/types";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

const profile = {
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
  spouseName: "",
  taxYears: "2025",
  createdAt: "2026-01-01T00:00:00.000Z",
  starred: false,
  snoozedUntil: null,
  avatarPath: null,
  portalAcceptedAt: null,
} satisfies Profile;

describe("engagement letter", () => {
  it("uses the firm letter and leaves the retainer off unless the work requires one", async () => {
    const bytes = await buildSignedPdf({
      kind: "engagement",
      profile,
      taxId: null,
      signaturePng: png,
      signedAt: new Date("2026-02-01T00:00:00.000Z"),
      ip: "127.0.0.1",
      userAgent: "test",
      services: ["Tax Filing Services"],
      retainerRequired: false,
      businessName: "",
    });
    const extracted = await extractText(new Uint8Array(bytes), { mergePages: true });
    const text = extracted.text;
    expect(text).toContain("Tax Client Engagement Letter");
    expect(text).toContain("TaxHelping2Day LLC");
    expect(text).toContain("No retainer is required");
    expect(text).not.toContain("DRAFT");
  });
});
