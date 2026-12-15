import { extractText } from "unpdf";
import { describe, expect, it } from "vitest";
import { buildEfileRecord, efileRecordName } from "@/lib/efile-pdf";
import { isReturnSignatureFile } from "@/lib/return-signature";
import { efileRecordId } from "@/lib/signed-copies";

const base = { signerName: "Jordan Lee", taxpayerName: "Sam Lee", taxYear: 2025, entity: "Lee household", returnVersion: 2 };

async function text(bytes: Uint8Array) {
  const { text } = await extractText(bytes, { mergePages: true });
  return text;
}

describe("Form 8879 record", () => {
  it("asks DocuSeal for the spouse's signature and date", async () => {
    const body = await text(await buildEfileRecord({ ...base, signer: "spouse" }));
    expect(body).toContain("{{Spouse signature;role=Spouse;type=signature");
    expect(body).toContain("{{Spouse date;role=Spouse;type=date}}");
  });

  it("records a signed taxpayer authorization without tags", async () => {
    const body = await text(await buildEfileRecord({
      ...base,
      signer: "taxpayer",
      signed: { at: new Date("2026-03-01T12:00:00Z"), typedName: "Sam Lee", signaturePng: null, evidence: "Signed in the portal. 203.0.113.9." },
    }));
    expect(body).toContain("/s/ Sam Lee");
    expect(body).toContain("version 2");
    expect(body).not.toContain("{{");
  });

  it("replaces characters the PDF font cannot draw", async () => {
    await expect(buildEfileRecord({ ...base, signer: "taxpayer", taxpayerName: "李 Lee" })).resolves.toBeInstanceOf(Uint8Array);
  });

  it("files the record with the return signatures and links it from the evidence", () => {
    expect(isReturnSignatureFile(efileRecordName({ signer: "spouse", taxYear: 2025, returnVersion: 2 }))).toBe(true);
    expect(efileRecordId("Signed in the portal. Record 0f8fad5b-d9cb-469f-a165-70867728950e.")).toBe("0f8fad5b-d9cb-469f-a165-70867728950e");
    expect(efileRecordId("Paper signature recorded by staff.")).toBeNull();
  });
});
