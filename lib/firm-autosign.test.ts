import { describe, expect, it } from "vitest";
import { firmStampFields, formatFirmDate } from "@/lib/firm-autosign";

const signedAt = new Date("2026-12-09T02:00:00.000Z");

describe("firm auto sign", () => {
  it("stamps the firm signature and the Chicago date", () => {
    const stamp = firmStampFields({
      signedAt,
      firmRole: "Tax Accountant",
      signaturePngBase64: "c2ln",
      template: {
        submitters: [
          { name: "Client", uuid: "client" },
          { name: "Tax Accountant", uuid: "firm" },
        ],
        fields: [
          { name: "Signature", type: "signature", submitter_uuid: "client" },
          { name: "Date", type: "date", submitter_uuid: "client", preferences: { format: "MM/DD/YYYY" } },
          { name: "Signature", type: "signature", submitter_uuid: "firm" },
          { name: "Date", type: "date", submitter_uuid: "firm", preferences: { format: "YYYY-MM-DD" } },
        ],
      },
    });
    expect(formatFirmDate(signedAt, "MM/DD/YYYY")).toBe("12/08/2026");
    expect(stamp?.signedAt).toBe("2026-12-09T02:00:00.000Z");
    expect(stamp?.dateLabel).toBe("2026-12-08");
    expect(stamp?.fields).toEqual([
      { name: "Signature", default_value: "c2ln", readonly: true },
      { name: "Date", default_value: "2026-12-08", readonly: true },
    ]);
  });

  it("does not guess when the firm signature cannot be told apart", () => {
    expect(firmStampFields({
      signedAt,
      firmRole: "Tax Accountant",
      signaturePngBase64: "c2ln",
      template: { fields: [{ name: "Signature", type: "signature" }] },
    })).toBeNull();
  });
});
