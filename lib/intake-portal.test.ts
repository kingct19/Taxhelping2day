import { describe, expect, it } from "vitest";
import { intakeFormRows } from "@/lib/intake-portal";

const signer = { email: "ada@example.com", status: "sent", sentAt: "2026-04-01T12:00:00.000Z", openedAt: null, completedAt: null };

describe("intake form rows", () => {
  it("lists the data form and the forms that apply to an individual return", () => {
    const rows = intakeFormRows({
      dataReady: false,
      dataHref: "/portal/data/return-1",
      taxpayerType: "individual",
      spouseName: "",
      packets: [
        {
          id: "packet-1",
          templateKind: "engagement",
          status: "sent",
          signUrl: "https://docuseal.com/s/abc",
          sentAt: "2026-04-01T12:00:00.000Z",
          preview: "https://docuseal.com/letter.png",
          signer,
        },
      ],
    });
    expect(rows.map((row) => row.title)).toEqual(["Data form", "Engagement letter", "Payment authorization", "Form 2848, taxpayer"]);
    expect(rows[0]).toMatchObject({ phase: "needed", href: "/portal/data/return-1", external: false });
    expect(rows[1]).toMatchObject({ phase: "sent", href: "https://docuseal.com/s/abc", external: true, preview: "https://docuseal.com/letter.png" });
    expect(rows[2]).toMatchObject({ phase: "needed", href: null });
  });

  it("uses the business forms when the return is a business, and a signed packet has no sign link", () => {
    const rows = intakeFormRows({
      dataReady: true,
      dataHref: "/portal/data/return-2",
      taxpayerType: "business",
      spouseName: "Pat",
      packets: [
        {
          id: "packet-2",
          templateKind: "engagement_business",
          status: "completed",
          signUrl: "https://docuseal.com/s/done",
          sentAt: "2026-04-01T12:00:00.000Z",
          preview: null,
          signer: { ...signer, status: "completed", completedAt: "2026-04-02T12:00:00.000Z" },
        },
      ],
    });
    expect(rows.map((row) => row.title)).toEqual(["Data form", "Business engagement letter", "Payment authorization", "Form 2848, business"]);
    expect(rows[0]).toMatchObject({ phase: "signed", href: "/portal/data/return-2" });
    expect(rows[1]).toMatchObject({ phase: "signed", href: null });
    expect(rows.some((row) => row.title.includes("spouse"))).toBe(false);
  });
});
