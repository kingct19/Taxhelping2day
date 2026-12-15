import { beforeEach, describe, expect, it, vi } from "vitest";
import { fullStaffAccess, noStaffAccess, type StaffAccess } from "@/lib/access";
import type { StaffRank } from "@/lib/teammates";

const viewer = vi.hoisted(() => ({ current: null as null | { id: string; role: string; staffRank: StaffRank; staffAccess?: StaffAccess } }));

vi.mock("@/lib/auth", () => ({
  requireProfile: async () => viewer.current,
}));

vi.mock("@/lib/store", () => ({
  getStore: () => ({
    readDocument: async () => ({
      record: { id: "d1", profileId: "client-1", filename: "w2.pdf", contentType: "application/pdf" },
      bytes: Buffer.from("pdf"),
    }),
    readSignature: async () => ({
      record: { id: "s1", profileId: "client-1", kind: "engagement" },
      bytes: Buffer.from("pdf"),
    }),
  }),
}));

const { GET: getDocument } = await import("@/app/(app)/files/documents/[id]/route");
const { GET: getSignature } = await import("@/app/(app)/files/signatures/[id]/route");

const context = { params: Promise.resolve({ id: "d1" }) };

function request() {
  return new Request("http://localhost/files/x");
}

describe("file routes", () => {
  beforeEach(() => {
    viewer.current = null;
  });

  it("hide documents and signed forms from Staff without access", async () => {
    viewer.current = { id: "s", role: "staff", staffRank: "staff", staffAccess: noStaffAccess() };
    expect((await getDocument(request(), context)).status).toBe(404);
    expect((await getSignature(request(), context)).status).toBe(404);
  });

  it("serve documents to Staff with Documents turned on, but not signed forms", async () => {
    viewer.current = { id: "s", role: "staff", staffRank: "staff", staffAccess: { ...noStaffAccess(), documents: true } };
    expect((await getDocument(request(), context)).status).toBe(200);
    expect((await getSignature(request(), context)).status).toBe(404);
  });

  it("serve everything to admins", async () => {
    viewer.current = { id: "a", role: "staff", staffRank: "admin", staffAccess: noStaffAccess() };
    expect((await getDocument(request(), context)).status).toBe(200);
    expect((await getSignature(request(), context)).status).toBe(200);
  });

  it("serve a client only their own files", async () => {
    viewer.current = { id: "client-1", role: "client", staffRank: "staff", staffAccess: fullStaffAccess() };
    expect((await getDocument(request(), context)).status).toBe(200);
    viewer.current = { id: "client-2", role: "client", staffRank: "staff" };
    expect((await getDocument(request(), context)).status).toBe(404);
  });
});
