import { describe, expect, it } from "vitest";
import { emptyClientIntake } from "@/lib/client-intake";
import { defaultFilingCatalog, parseFilingCatalog } from "@/lib/filing-catalog";
import { applyDocumentOverrides, bankAccessRequest, documentSetRows, documentsForId, serviceDocumentRequests, serviceSeasonFor } from "@/lib/season";
import { corporateFilingType, type DocumentRecord, type Profile, type SignatureRecord } from "@/lib/types";

const profile: Profile = {
  id: "profile-1",
  email: "owner@example.com",
  role: "client",
  staffRank: "staff",
  staffStatus: "active",
  name: "Lee Holdings",
  phone: "2545550100",
  address: "1 Main",
  city: "Hamilton",
  state: "TX",
  zip: "76531",
  taxpayerType: "business",
  taxIdLast4: "1234",
  spouseName: "",
  taxYears: "2025",
  intake: emptyClientIntake(),
  createdAt: "2026-01-01T00:00:00.000Z",
  starred: false,
  snoozedUntil: null,
  avatarPath: null,
  portalAcceptedAt: null,
};

function signature(kind: SignatureRecord["kind"]): SignatureRecord {
  return { id: kind, profileId: profile.id, kind, signedAt: "2026-02-01T00:00:00.000Z", ip: "127.0.0.1", userAgent: "test" };
}

function document(id: string, kind: DocumentRecord["kind"]): DocumentRecord {
  return { id, profileId: profile.id, returnId: "return-1", kind, filename: `${id}.pdf`, contentType: "application/pdf", createdAt: "2026-02-02T00:00:00.000Z" };
}

describe("serviceDocumentRequests", () => {
  it("asks bookkeeping clients for statements, accountant access, or a login", () => {
    expect(serviceDocumentRequests(["bookkeeping"]).map((request) => request.title)).toEqual(["Photo ID", bankAccessRequest.title]);
    expect(bankAccessRequest.detail).toMatch(/statements.*accountant user.*login/);
  });

  it("keeps books and statements for other services", () => {
    expect(serviceDocumentRequests(["payroll"]).map((request) => request.title)).toEqual(["Photo ID", "Books and statements"]);
    expect(serviceDocumentRequests()).toEqual(serviceDocumentRequests(["planning"]));
  });
});

describe("serviceSeasonFor", () => {
  const files = [document("id", "photo_id"), document("statements", "other")];

  it("holds bookkeeping at the intake forms until the banking form is signed, with no POA", () => {
    expect(serviceSeasonFor(profile, [signature("engagement")], files, [], true, ["bookkeeping"])).toBe("letter");
    expect(serviceSeasonFor(profile, [signature("engagement"), signature("bank")], files, [], true, ["bookkeeping"])).toBe("ready");
  });

  it("needs the saved service form and the bank access", () => {
    const signed = [signature("engagement"), signature("bank")];
    expect(serviceSeasonFor(profile, signed, files, [], false, ["bookkeeping"])).toBe("letter");
    expect(serviceSeasonFor(profile, signed, [document("id", "photo_id")], [], true, ["bookkeeping"])).toBe("documents");
  });

  it("follows the client's document overrides", () => {
    const signed = [signature("engagement"), signature("bank")];
    const lease = { kind: "1099" as const, title: "Lease", detail: "", required: true };
    expect(serviceSeasonFor(profile, signed, files, [], true, ["bookkeeping"], { added: [lease], removed: [] })).toBe("documents");
    expect(serviceSeasonFor(profile, signed, [document("id", "photo_id")], [], true, ["bookkeeping"], { added: [], removed: [bankAccessRequest.title] })).toBe("ready");
  });
});

describe("corporate filing type", () => {
  it("has its own document list and is in the default catalog", () => {
    const titles = documentsForId(corporateFilingType).map((request) => request.title);
    expect(titles).toContain("Last year's Form 1120, 1120-S, or 1065");
    expect(titles).toContain("Owners and ownership");
    const type = defaultFilingCatalog().types.find((item) => item.id === corporateFilingType);
    expect(type).toMatchObject({ label: "Corporate tax", form: "1120/1120-S/1065" });
    expect(type?.documents.map((item) => item.title)).toEqual(titles);
  });

  it("survives a saved catalog that predates it", () => {
    const catalog = parseFilingCatalog({ types: [] });
    expect(catalog.types.some((item) => item.id === corporateFilingType)).toBe(true);
  });
});

describe("applyDocumentOverrides", () => {
  const base = serviceDocumentRequests(["payroll"]);
  const lease = { kind: "other" as const, title: "Lease", detail: "", required: false };

  it("removes and adds documents for one client", () => {
    const next = applyDocumentOverrides(base, { added: [lease], removed: ["Books and statements"] });
    expect(next.map((request) => request.title)).toEqual(["Photo ID", "Lease"]);
  });

  it("does not duplicate a standard document", () => {
    expect(applyDocumentOverrides(base, { added: [{ ...lease, title: "Photo ID" }], removed: [] })).toEqual(base);
  });

  it("lists standard, removed, and added rows for staff", () => {
    expect(documentSetRows(base, { added: [lease], removed: ["Photo ID"] })).toEqual([
      { title: "Photo ID", required: true, origin: "removed" },
      { title: "Books and statements", required: true, origin: "standard" },
      { title: "Lease", required: false, origin: "added" },
    ]);
  });
});
