import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyDesk } from "@/lib/return-desk";

type Row = Record<string, unknown>;

const state = vi.hoisted(() => ({
  me: null as Row | null,
  profiles: [] as Row[],
  returns: [] as Row[],
  messages: [] as Row[],
  invited: [] as string[],
  failInvite: new Set<string>(),
}));

const effects = vi.hoisted(() => ({
  draftEngagementInvoice: vi.fn(async () => undefined),
  sendEngagementFee: vi.fn(async () => undefined),
  updateProfile: vi.fn(async (id: string, patch: Row) => ({ id, ...patch })),
}));

vi.unmock("@/lib/actions");
vi.mock("server-only", () => ({}));
vi.mock("@clerk/nextjs/server", () => ({
  clerkClient: async () => ({
    invitations: {
      createInvitation: async ({ emailAddress }: { emailAddress: string }) => {
        if (state.failInvite.has(emailAddress)) throw new Error("rate limited");
        state.invited.push(emailAddress);
      },
    },
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "localhost:3000" }) }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(`redirect:${path}`); }, unstable_rethrow: () => undefined }));
vi.mock("@/lib/auth", () => ({
  requireProfile: async (role?: string) => {
    if (!state.me || (role && state.me.role !== role)) throw new Error("redirect:/sign-in");
    return state.me;
  },
  requireAccess: async () => state.me,
  requireOwnerOrAdmin: async () => state.me,
}));
vi.mock("@/lib/monitoring", () => ({ reportError: () => undefined }));
vi.mock("@/lib/automation-run", () => ({
  runDocumentsReady: async () => undefined,
  runEfileSigned: async () => undefined,
  runEnteredStage: async () => undefined,
  runFilingAccepted: async () => undefined,
  runInvited: async () => undefined,
  runProfileComplete: async () => undefined,
  runReturnCancelled: async () => undefined,
  runTagChange: async () => undefined,
}));
vi.mock("@/lib/integrations/sync", () => ({ syncClient: async () => undefined, syncDocument: async () => undefined, syncReturn: async () => undefined, syncSignature: async () => undefined }));
vi.mock("@/lib/integrations/engagement-fee", () => ({
  sendEngagementFee: effects.sendEngagementFee,
  refundEngagementFee: async () => undefined,
  markEngagementFeeRefunded: async () => undefined,
}));
vi.mock("@/lib/integrations/invoicing", () => ({
  draftEngagementInvoice: effects.draftEngagementInvoice,
  invoicingConnected: async () => false,
  syncInvoiceDraft: async () => undefined,
  withdrawInvoice: async () => undefined,
}));
vi.mock("@/lib/store", () => ({
  getStore: () => ({
    listProfiles: async () => state.profiles,
    createClient: async ({ email, name }: { email: string; name: string }) => {
      const profile = { id: `client_${state.profiles.length + 1}`, role: "client", email, name, taxpayerType: "individual" };
      state.profiles.push(profile);
      return profile;
    },
    updateProfile: effects.updateProfile,
    addMessage: async (message: Row) => {
      state.messages.push(message);
    },
    createReturn: async (input: Row) => {
      state.returns.push({ id: `return_${state.returns.length + 1}`, ...input, desk: emptyDesk() });
    },
    listTeamReturns: async (profileId: string) => state.returns.filter((item) => item.profileId === profileId),
    updateWorkflow: async (id: string, next: Row) => {
      state.returns = state.returns.map((item) => (item.id === id ? next : item));
      return next;
    },
  }),
}));

const { bulkInviteClients } = await import("@/lib/actions");

const owner = { id: "staff_1", role: "staff", staffRank: "owner", staffStatus: "active", name: "Kindle", email: "kindle@example.com" };

beforeEach(() => {
  vi.clearAllMocks();
  state.me = owner;
  state.profiles = [owner, { id: "client_0", role: "client", email: "known@example.com", name: "Known" }];
  state.returns = [];
  state.messages = [];
  state.invited = [];
  state.failInvite = new Set();
});

describe("bulkInviteClients", () => {
  it("invites new clients, skips people already on the desk, and reports each row", async () => {
    state.failInvite.add("late@example.com");
    const outcome = await bulkInviteClients([
      { name: "New Person", email: "new@example.com", taxpayerType: null, services: [] },
      { name: "Known", email: "known@example.com", taxpayerType: null, services: [] },
      { name: "Kindle", email: "kindle@example.com", taxpayerType: null, services: [] },
      { name: "Late", email: "late@example.com", taxpayerType: null, services: [] },
      { name: "Twice", email: "new@example.com", taxpayerType: null, services: [] },
    ]);
    expect(outcome.error).toBeNull();
    const byName = Object.fromEntries(outcome.results.map((row) => [row.name, row]));
    expect(byName["New Person"]).toMatchObject({ status: "invited" });
    expect(byName.Known).toMatchObject({ status: "skipped", message: "Already a client." });
    expect(byName.Kindle).toMatchObject({ status: "skipped", message: "Already a teammate." });
    expect(byName.Twice).toMatchObject({ status: "skipped", message: "Listed more than once." });
    expect(byName.Late).toMatchObject({ status: "error" });
    expect(byName.Late?.message).toContain("invite email did not send");
    expect(state.invited).toEqual(["new@example.com"]);
    expect(state.messages.filter((message) => message.body === "Invited to the portal.")).toHaveLength(2);
  });

  it("sets the taxpayer type and opens a service file when services are listed", async () => {
    const outcome = await bulkInviteClients([{ name: "Lee Holdings", email: "books@lee.example", taxpayerType: "business", services: ["bookkeeping", "payroll"] }]);
    expect(outcome.results[0]).toMatchObject({ status: "invited" });
    expect(effects.updateProfile).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ taxpayerType: "business", filingTypes: ["business"] }));
    expect(state.returns).toEqual([expect.objectContaining({ entity: "Lee Holdings", taxpayerType: "business", services: ["bookkeeping", "payroll"] })]);
    expect(state.returns[0]?.desk).toMatchObject({ intakeAnswered: true, serviceSavedAt: expect.any(String) });
    expect(effects.draftEngagementInvoice).toHaveBeenCalledWith(state.returns[0]?.id);
  });

  it("skips everyone when the same file is imported again", async () => {
    const file = [
      { name: "Lee Holdings", email: "books@lee.example", taxpayerType: "business" as const, services: ["bookkeeping" as const] },
      { name: "New Person", email: "New@Example.com", taxpayerType: null, services: [] },
    ];
    await bulkInviteClients(file);
    const again = await bulkInviteClients(file);
    expect(again.results.map((row) => row.status)).toEqual(["skipped", "skipped"]);
    expect(state.invited).toEqual(["books@lee.example", "new@example.com"]);
    expect(state.returns).toHaveLength(1);
    expect(effects.sendEngagementFee).toHaveBeenCalledTimes(2);
  });

  it("skips rows another import is still working on", async () => {
    const rows = [{ name: "New", email: "new@example.com", taxpayerType: null, services: [] }];
    const [first, second] = await Promise.all([bulkInviteClients(rows), bulkInviteClients(rows)]);
    expect([first.results[0]?.status, second.results[0]?.status].sort()).toEqual(["invited", "skipped"]);
    expect(state.invited).toEqual(["new@example.com"]);
  });

  it("rejects bad rows sent around the browser check", async () => {
    const outcome = await bulkInviteClients([{ name: "", email: "nope", taxpayerType: null, services: [] }]);
    expect(outcome.error).toBeTruthy();
    expect(state.invited).toEqual([]);
  });

  it("needs intake access", async () => {
    state.me = { ...owner, staffRank: "staff", staffAccess: { documents: true, signedForms: true, intake: false, identity: true, billing: true } };
    const outcome = await bulkInviteClients([{ name: "New", email: "new@example.com", taxpayerType: null, services: [] }]);
    expect(outcome.error).toContain("intake");
    expect(state.invited).toEqual([]);
  });
});
