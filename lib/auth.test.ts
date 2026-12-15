import { beforeEach, describe, expect, it, vi } from "vitest";
import { noStaffAccess } from "@/lib/access";

const state = vi.hoisted(() => ({
  signedIn: true,
  email: "Person@Example.com" as string | null,
  profile: null as null | Record<string, unknown>,
  allowed: true,
  firstAccept: false,
  listedEmails: [] as string[],
}));

const store = vi.hoisted(() => ({
  ensureStaff: vi.fn(async () => undefined),
  getProfileByEmail: vi.fn(async (email: string) => (email ? state.profile : null)),
  isStaffAllowed: vi.fn(async () => state.allowed),
  markPortalAccepted: vi.fn(async () => state.firstAccept),
}));

const runAccepted = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ isAuthenticated: state.signedIn }),
  currentUser: async () => (state.email ? { primaryEmailAddress: { emailAddress: state.email } } : null),
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));

vi.mock("@/lib/firm", () => ({ staffEmails: () => state.listedEmails }));
vi.mock("@/lib/automation-run", () => ({ runAccepted }));
vi.mock("@/lib/store", () => ({ getStore: () => store }));

const { getStaffProfile, requireAccess, requireProfile } = await import("@/lib/auth");

function staff(overrides: Record<string, unknown> = {}) {
  return { id: "staff_1", email: "person@example.com", role: "staff", staffRank: "staff", staffStatus: "active", staffAccess: noStaffAccess(), ...overrides };
}

function client(overrides: Record<string, unknown> = {}) {
  return { id: "client_1", email: "person@example.com", role: "client", portalAcceptedAt: "2026-01-01T00:00:00.000Z", ...overrides };
}

beforeEach(() => {
  vi.clearAllMocks();
  state.signedIn = true;
  state.email = "Person@Example.com";
  state.profile = null;
  state.allowed = true;
  state.firstAccept = false;
  state.listedEmails = [];
});

describe("requireProfile", () => {
  it("sends signed-out visitors to sign in", async () => {
    state.signedIn = false;
    await expect(requireProfile()).rejects.toThrow("redirect:/sign-in");
  });

  it("sends a Clerk user with no email to sign in", async () => {
    state.email = null;
    await expect(requireProfile()).rejects.toThrow("redirect:/sign-in");
  });

  it("looks people up by lowercased email and refuses anyone not on file", async () => {
    await expect(requireProfile()).rejects.toThrow("redirect:/not-on-file");
    expect(store.getProfileByEmail).toHaveBeenCalledWith("person@example.com");
  });

  it("refuses staff who are no longer on the allow list", async () => {
    state.profile = staff();
    state.allowed = false;
    await expect(requireProfile("staff")).rejects.toThrow("redirect:/not-on-file");
  });

  it("lets staff in through STAFF_EMAILS even when the stored list is empty", async () => {
    state.profile = staff();
    state.allowed = false;
    state.listedEmails = ["person@example.com"];
    await expect(requireProfile("staff")).resolves.toMatchObject({ id: "staff_1" });
  });

  it("refuses inactive staff", async () => {
    state.profile = staff({ staffStatus: "inactive" });
    await expect(requireProfile("staff")).rejects.toThrow("redirect:/not-on-file");
  });

  it("keeps clients out of the desk and staff out of the portal", async () => {
    state.profile = client();
    await expect(requireProfile("staff")).rejects.toThrow("redirect:/portal");
    state.profile = staff();
    await expect(requireProfile("client")).rejects.toThrow("redirect:/dashboard");
  });

  it("runs the accepted automations only the first time a client arrives", async () => {
    state.profile = client({ portalAcceptedAt: null });
    state.firstAccept = true;
    await requireProfile("client");
    expect(runAccepted).toHaveBeenCalledWith("client_1", false);
    state.firstAccept = false;
    await requireProfile("client");
    expect(runAccepted).toHaveBeenCalledTimes(1);
  });
});

describe("getStaffProfile", () => {
  it("returns null instead of redirecting for clients and strangers", async () => {
    expect(await getStaffProfile()).toBeNull();
    state.profile = client();
    expect(await getStaffProfile()).toBeNull();
    state.profile = staff();
    expect(await getStaffProfile()).toMatchObject({ id: "staff_1" });
  });
});

describe("requireAccess", () => {
  it("blocks staff from areas that are turned off for them", async () => {
    state.profile = staff();
    await expect(requireAccess("documents")).rejects.toThrow();
    state.profile = staff({ staffAccess: { ...noStaffAccess(), documents: true } });
    await expect(requireAccess("documents")).resolves.toMatchObject({ id: "staff_1" });
  });
});
