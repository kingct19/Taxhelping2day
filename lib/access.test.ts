import { describe, expect, it } from "vitest";
import { canManageAccess, canView, effectiveAccess, fullStaffAccess, isOwnerOrAdmin, noStaffAccess, parseStaffAccess, readableStaffAccess, withoutFileDetails } from "@/lib/access";
import { teammateUpdateError, type StaffRank } from "@/lib/teammates";

function staff(id: string, staffRank: StaffRank, staffAccess = noStaffAccess()) {
  return { id, role: "staff", staffRank, staffAccess };
}

describe("canView", () => {
  it("lets owners and admins see every area", () => {
    for (const rank of ["owner", "admin"] as const) {
      const viewer = staff("a", rank);
      expect(canView(viewer, "documents")).toBe(true);
      expect(canView(viewer, "billing")).toBe(true);
      expect(effectiveAccess(viewer)).toEqual(fullStaffAccess());
    }
  });

  it("limits Staff to the areas turned on for them", () => {
    const viewer = staff("s", "staff", { ...noStaffAccess(), documents: true });
    expect(canView(viewer, "documents")).toBe(true);
    expect(canView(viewer, "signedForms")).toBe(false);
    expect(canView(viewer, "identity")).toBe(false);
  });

  it("treats missing access on a Staff teammate as nothing turned on", () => {
    expect(canView({ id: "s", role: "staff", staffRank: "staff" }, "documents")).toBe(false);
  });

  it("lets a client see only their own file", () => {
    const client = { id: "c1", role: "client", staffRank: "staff" as const };
    expect(canView(client, "documents", "c1")).toBe(true);
    expect(canView(client, "documents", "c2")).toBe(false);
  });
});

describe("canManageAccess", () => {
  it("allows owners and admins to change Staff teammates only", () => {
    expect(canManageAccess(staff("o", "owner"), staff("s", "staff"))).toBe(true);
    expect(canManageAccess(staff("a", "admin"), staff("s", "staff"))).toBe(true);
    expect(canManageAccess(staff("a", "admin"), staff("o", "owner"))).toBe(false);
    expect(canManageAccess(staff("a", "admin"), staff("b", "admin"))).toBe(false);
  });

  it("blocks Staff from changing access", () => {
    expect(canManageAccess(staff("s", "staff"))).toBe(false);
    expect(canManageAccess(staff("s", "staff"), staff("t", "staff"))).toBe(false);
  });

  it("allows the defaults to be changed by owners and admins", () => {
    expect(canManageAccess(staff("o", "owner"))).toBe(true);
    expect(canManageAccess(staff("a", "admin"))).toBe(true);
  });
});

describe("isOwnerOrAdmin", () => {
  it("covers every rank", () => {
    expect(isOwnerOrAdmin(staff("o", "owner"))).toBe(true);
    expect(isOwnerOrAdmin(staff("a", "admin"))).toBe(true);
    expect(isOwnerOrAdmin(staff("s", "staff"))).toBe(false);
    expect(isOwnerOrAdmin({ role: "client", staffRank: "owner" })).toBe(false);
  });
});

describe("parseStaffAccess", () => {
  it("rejects partial or malformed input", () => {
    expect(parseStaffAccess({ documents: true })).toBeNull();
    expect(parseStaffAccess("yes")).toBeNull();
    expect(readableStaffAccess(null)).toEqual(noStaffAccess());
  });

  it("reads a complete record", () => {
    expect(parseStaffAccess(fullStaffAccess())).toEqual(fullStaffAccess());
  });
});

describe("teammateUpdateError with admins", () => {
  const base = { actorId: "a", targetId: "s", nextRank: "staff" as const, nextStatus: "active" as const, activeOwnerIds: ["o"] };

  it("blocks admins from changing roles or status", () => {
    expect(teammateUpdateError({ ...base, actorRank: "admin" })).toBe("Only an owner can change teammates.");
  });

  it("lets an owner make someone an admin", () => {
    expect(teammateUpdateError({ ...base, actorId: "o", actorRank: "owner", nextRank: "admin" })).toBeNull();
  });

  it("keeps at least one active owner when an owner becomes an admin", () => {
    expect(teammateUpdateError({ ...base, actorId: "x", actorRank: "owner", targetId: "o", nextRank: "admin" })).toBe("The desk needs at least one active owner.");
  });
});

describe("withoutFileDetails", () => {
  const upload = { body: "Uploaded W-2 2025.pdf for review.", documentId: "doc-1", attachments: [] };
  const chat = { body: "See attached", documentId: null, attachments: [{ id: "a", name: "bank.pdf", url: "/files/documents/a", size: "", type: "file" as const, documentId: "a" }] };
  const plain = { body: "Thanks!", documentId: null, attachments: [] };

  it("keeps everything for teammates with document access", () => {
    expect(withoutFileDetails([upload, chat], fullStaffAccess())).toEqual([upload, chat]);
  });

  it("hides file names and attachments otherwise", () => {
    const [shownUpload, shownChat, shownPlain] = withoutFileDetails([upload, chat, plain], noStaffAccess());
    expect(shownUpload).toMatchObject({ body: "A file was added.", documentId: "doc-1", attachments: [] });
    expect(shownChat).toMatchObject({ body: "See attached", attachments: [] });
    expect(shownPlain).toBe(plain);
  });
});
