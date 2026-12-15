import { beforeEach, describe, expect, it, vi } from "vitest";
import { noStaffAccess } from "@/lib/access";
import type { StaffRank } from "@/lib/teammates";

const state = vi.hoisted(() => ({
  email: "viewer@example.com",
  profile: null as null | Record<string, unknown>,
}));

const store = vi.hoisted(() => ({
  ensureStaff: vi.fn(async () => undefined),
  getProfileByEmail: vi.fn(async () => state.profile),
  isStaffAllowed: vi.fn(async () => true),
  markPortalAccepted: vi.fn(async () => false),
  saveSignInMethods: vi.fn(async () => undefined),
  saveOfficeHours: vi.fn(async () => undefined),
  saveSavedReplies: vi.fn(async () => undefined),
  listAutomations: vi.fn(async () => []),
  listTags: vi.fn(async () => []),
  saveAutomation: vi.fn(async () => undefined),
  deleteAutomation: vi.fn(async () => undefined),
  setAutomationEnabled: vi.fn(async () => undefined),
  saveTag: vi.fn(async () => ({ id: "t1" })),
  deleteTag: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ isAuthenticated: true }),
  currentUser: async () => ({ primaryEmailAddress: { emailAddress: state.email } }),
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/firm", () => ({ staffEmails: () => [] }));
vi.mock("@/lib/automation-run", () => ({ runAccepted: async () => undefined, runTagChange: async () => undefined }));
vi.mock("@/lib/store", () => ({ getStore: () => store }));

const { requireOwnerOrAdmin, requireSettingsPage } = await import("@/lib/auth");
const { saveSignInMethodsAction } = await import("@/lib/sign-in-actions");
const { saveOfficeHoursAction } = await import("@/lib/office-hours-actions");
const { saveSavedRepliesAction } = await import("@/lib/saved-reply-actions");
const { deleteAutomationAction, deleteTagAction, saveAutomationAction, saveTagAction, setAutomationEnabledAction } = await import("@/lib/automation-actions");

function signInAs(staffRank: StaffRank) {
  state.profile = { id: staffRank, email: state.email, role: "staff", staffRank, staffStatus: "active", staffAccess: noStaffAccess() };
}

const blocked = "Only an owner or admin can change practice settings.";

describe("settings access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sends Staff from practice settings pages to their profile", async () => {
    signInAs("staff");
    await expect(requireSettingsPage()).rejects.toThrow("redirect:/settings/profile");
  });

  it.each(["owner", "admin"] as const)("lets %s open practice settings pages", async (rank) => {
    signInAs(rank);
    await expect(requireSettingsPage()).resolves.toMatchObject({ staffRank: rank });
    await expect(requireOwnerOrAdmin()).resolves.toMatchObject({ staffRank: rank });
  });

  it("refuses every practice settings save from Staff without touching the store", async () => {
    signInAs("staff");
    const saves = [
      () => saveSignInMethodsAction({} as never),
      () => saveOfficeHoursAction({} as never),
      () => saveSavedRepliesAction([]),
      () => saveAutomationAction({} as never),
      () => deleteAutomationAction("a1"),
      () => setAutomationEnabledAction("a1", false),
      () => saveTagAction("VIP"),
      () => deleteTagAction("t1"),
    ];
    for (const save of saves) await expect(save()).rejects.toThrow(blocked);
    for (const write of [store.saveSignInMethods, store.saveOfficeHours, store.saveSavedReplies, store.saveAutomation, store.deleteAutomation, store.setAutomationEnabled, store.saveTag, store.deleteTag]) {
      expect(write).not.toHaveBeenCalled();
    }
  });

  it("lets an admin save practice settings", async () => {
    signInAs("admin");
    await deleteAutomationAction("a1");
    await setAutomationEnabledAction("a1", false);
    await expect(saveTagAction("VIP")).resolves.toEqual({ error: null });
    await expect(deleteTagAction("t1")).resolves.toEqual({ error: null });
    expect(store.deleteAutomation).toHaveBeenCalledWith("a1");
    expect(store.setAutomationEnabled).toHaveBeenCalledWith("a1", false);
    expect(store.saveTag).toHaveBeenCalledWith("VIP", undefined);
    expect(store.deleteTag).toHaveBeenCalledWith("t1");
  });
});
