import { describe, expect, it } from "vitest";
import { accountFolder, copiesInFolder, signedCopies } from "@/lib/signed-copies";
import type { SignatureRecord } from "@/lib/types";

const engagement: SignatureRecord = {
  id: "sig-1",
  profileId: "profile-1",
  kind: "engagement",
  signedAt: "2026-03-02",
  ip: "",
  userAgent: "",
};

describe("signed copies", () => {
  it("keeps signed packet files, skips the audit log, and uses the original file index", () => {
    const copies = signedCopies({
      packets: [
        {
          id: "packet-1",
          returnId: "return-1",
          templateKind: "engagement",
          templateName: "Engagement letter",
          preview: "https://docuseal.com/preview.png",
          status: "completed",
          files: [{ name: "Engagement letter.pdf" }, { name: "Signature audit log.pdf" }],
          signUrl: null,
          signer: undefined,
          signedAt: "2026-04-02T12:00:00.000Z",
        },
        {
          id: "packet-2",
          returnId: "return-1",
          templateKind: "payment",
          templateName: "Payment authorization",
          preview: null,
          status: "sent",
          files: [{ name: "Payment authorization.pdf" }],
          signUrl: "https://docuseal.com/s/pay",
          signer: { email: "ada@example.com", status: "sent", sentAt: "2026-04-01T12:00:00.000Z", openedAt: null, completedAt: null },
          signedAt: null,
        },
      ],
      signatures: [engagement],
      returns: [{ id: "return-1", label: "2026 test client" }],
      previewForKind: () => null,
    });
    expect(copies.map((copy) => copy.title)).toEqual(["Payment authorization", "Engagement letter"]);
    expect(copies[0]).toMatchObject({ phase: "sent", action: "sign", href: "https://docuseal.com/s/pay", external: true });
    expect(copies[1]).toMatchObject({
      returnId: "return-1",
      title: "Engagement letter",
      detail: "2026 test client · Signed Apr 2, 2026",
      href: "/files/packets/packet-1/0",
      action: "download",
      preview: "https://docuseal.com/preview.png",
    });
    expect(copiesInFolder(copies, "return-2")).toEqual([]);
    expect(copiesInFolder(copies, "return-1")).toHaveLength(2);
    expect(copiesInFolder([{ ...copies[0], returnId: null }], accountFolder)).toHaveLength(1);
  });

  it("shows a saved signature when that form has no completed packet", () => {
    const copies = signedCopies({
      packets: [],
      signatures: [engagement],
      returns: [],
      previewForKind: (kind) => (kind === "engagement" ? "https://docuseal.com/letter.png" : null),
    });
    expect(copies[0]).toMatchObject({
      id: "sig-1",
      returnId: null,
      title: "Engagement letter",
      href: "/files/signatures/sig-1",
      preview: "https://docuseal.com/letter.png",
    });
  });
});
