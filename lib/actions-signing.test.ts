import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;

const returnId = "11111111-1111-4111-8111-111111111111";

const state = vi.hoisted(() => ({
  me: null as Row | null,
  profiles: {} as Record<string, Row>,
  returns: {} as Record<string, Row>,
  authorizations: [] as Row[],
  documents: [] as Row[],
  messages: [] as Row[],
  tags: [] as Row[],
  returnTags: new Set<string>(),
  staleIds: new Set<string>(),
}));

const effects = vi.hoisted(() => ({
  runEfileSigned: vi.fn(async () => undefined),
  runTagChange: vi.fn(async () => undefined),
  notifyClientActivity: vi.fn(async () => undefined),
  notifyAssignment: vi.fn(async () => undefined),
  syncDocument: vi.fn(async () => undefined),
  syncReturn: vi.fn(async () => undefined),
}));

vi.unmock("@/lib/actions");
vi.mock("server-only", () => ({}));
vi.mock("@clerk/nextjs/server", () => ({ clerkClient: async () => ({}) }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.9", "user-agent": "vitest" }) }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
  unstable_rethrow: () => undefined,
}));
vi.mock("@/lib/auth", () => ({
  requireProfile: async (role?: string) => {
    if (!state.me || (role && state.me.role !== role)) throw new Error("redirect:/sign-in");
    return state.me;
  },
  requireAccess: async () => state.me,
  requireOwnerOrAdmin: async () => state.me,
}));
vi.mock("@/lib/monitoring", () => ({ reportError: () => undefined }));
vi.mock("@/lib/efile-signing", () => ({ sendSpouseEfile: async () => null, spouseSubmissionId: () => null }));
vi.mock("@/lib/automation-run", () => ({
  runDocumentsReady: async () => undefined,
  runEfileSigned: effects.runEfileSigned,
  runEnteredStage: async () => undefined,
  runFilingAccepted: async () => undefined,
  runInvited: async () => undefined,
  runProfileComplete: async () => undefined,
  runReturnCancelled: async () => undefined,
  runTagChange: effects.runTagChange,
}));
vi.mock("@/lib/notifications", () => ({
  emailClient: async () => undefined,
  notifyAssignment: effects.notifyAssignment,
  notifyClientActivity: effects.notifyClientActivity,
  notifyClientReply: async () => undefined,
  notifyNoteMentions: async () => undefined,
  notifyReviewer: async () => undefined,
}));
vi.mock("@/lib/integrations/sync", () => ({
  syncClient: async () => undefined,
  syncDocument: effects.syncDocument,
  syncReturn: effects.syncReturn,
  syncSignature: async () => undefined,
}));
vi.mock("@/lib/store", () => ({
  getStore: () => ({
    getProfile: async (id: string) => state.profiles[id] ?? null,
    getReturn: async (id: string) => state.returns[id] ?? null,
    listAuthorizations: async () => state.authorizations,
    saveAuthorization: async (row: Row) => {
      const index = state.authorizations.findIndex((item) => item.signer === row.signer && item.returnVersion === row.returnVersion);
      if (index >= 0) state.authorizations[index] = { ...state.authorizations[index], ...row };
    },
    addDocument: async (document: Row) => {
      const saved = { id: `doc_${state.documents.length + 1}`, ...document };
      state.documents.push(saved);
      return saved;
    },
    addMessage: async (message: Row) => {
      state.messages.push(message);
    },
    listTags: async () => state.tags,
    addReturnTag: async (id: string, tagId: string) => {
      const key = `${id}:${tagId}`;
      if (state.returnTags.has(key)) return { created: false };
      state.returnTags.add(key);
      return { created: true, createdAt: "2026-04-01T00:00:00.000Z" };
    },
    updateWorkflow: async (id: string, next: Row) => {
      if (state.staleIds.has(id)) return null;
      state.returns[id] = next;
      return next;
    },
  }),
}));

const { attestEfile, bulkUpdateReturns } = await import("@/lib/actions");

const client = { id: "client_1", role: "client", name: "Pat Example", email: "pat@example.com" };
const staffer = { id: "staff_1", role: "staff", staffRank: "staff", staffStatus: "active", name: "Sam Staff", email: "sam@example.com" };

function attestForm(fields: Record<string, string> = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries({ signer: "taxpayer", confirm: "yes", name: "Pat Example", ...fields })) form.set(key, value);
  return form;
}

beforeEach(() => {
  vi.clearAllMocks();
  state.me = client;
  state.profiles = { client_1: client, staff_1: staffer, staff_2: { ...staffer, id: "staff_2", name: "Robin Preparer" } };
  state.returns = { [returnId]: { id: returnId, profileId: "client_1", taxYear: 2025, entity: "individual", returnVersion: 2, owner: null } };
  state.authorizations = [{ returnId, signer: "taxpayer", returnVersion: 2, status: "needed", method: "", evidence: "" }];
  state.documents = [];
  state.messages = [];
  state.tags = [{ id: "tag_1", name: "Extension" }];
  state.returnTags = new Set();
  state.staleIds = new Set();
});

describe("attestEfile", () => {
  it("signs the current version, files the 8879 record and moves the return on", async () => {
    await expect(attestEfile(returnId, attestForm())).rejects.toThrow("redirect:/portal");
    expect(state.documents).toEqual([expect.objectContaining({ returnId, contentType: "application/pdf" })]);
    expect(Buffer.from(state.documents[0].bytes as Uint8Array).subarray(0, 5).toString()).toBe("%PDF-");
    expect(state.authorizations[0]).toMatchObject({ status: "signed", method: "attested" });
    expect(String(state.authorizations[0].evidence)).toContain("Attested Pat Example.");
    expect(String(state.authorizations[0].evidence)).toContain("203.0.113.9");
    expect(effects.runEfileSigned).toHaveBeenCalledWith(returnId);
  });

  it("requires the confirmation box and the name on the return", async () => {
    expect(await attestEfile(returnId, attestForm({ confirm: "" }))).toEqual({ error: "Confirm the authorization." });
    expect(await attestEfile(returnId, attestForm({ name: "Someone Else" }))).toEqual({ error: "Type the name on this return." });
    expect(await attestEfile(returnId, attestForm({ name: "" }))).toEqual({ error: "Sign the return." });
    expect(state.documents).toHaveLength(0);
  });

  it("accepts the name with different spacing and case", async () => {
    await expect(attestEfile(returnId, attestForm({ name: "  pat   EXAMPLE " }))).rejects.toThrow("redirect:/portal");
    expect(state.authorizations[0]).toMatchObject({ status: "signed" });
  });

  it("refuses another client's return and a version that is already signed", async () => {
    state.returns[returnId] = { ...state.returns[returnId], profileId: "client_2" };
    expect(await attestEfile(returnId, attestForm())).toEqual({ error: "Return not found." });
    state.returns[returnId] = { ...state.returns[returnId], profileId: "client_1" };
    state.authorizations[0] = { ...state.authorizations[0], status: "signed" };
    expect(await attestEfile(returnId, attestForm())).toEqual({ error: "This version does not need that signature." });
  });

  it("does not let the taxpayer sign for the spouse", async () => {
    expect(await attestEfile(returnId, attestForm({ signer: "spouse" }))).toEqual({ error: "Confirm the authorization." });
  });
});

describe("bulkUpdateReturns", () => {
  const second = "22222222-2222-4222-8222-222222222222";

  function bulkForm(fields: Record<string, string>, ids: string[]) {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.set(key, value);
    for (const id of ids) form.append("returnId", id);
    return form;
  }

  beforeEach(() => {
    state.me = staffer;
    state.returns[second] = { id: second, profileId: "client_1", taxYear: 2024, entity: "individual", returnVersion: 1, owner: null };
  });

  it("is for staff only", async () => {
    state.me = client;
    await expect(bulkUpdateReturns(bulkForm({ intent: "tag", tagId: "tag_1" }, [returnId]))).rejects.toThrow();
  });

  it("asks for a selection and caps the batch", async () => {
    expect(await bulkUpdateReturns(bulkForm({ intent: "tag", tagId: "tag_1" }, []))).toEqual({ error: "Tick the returns to change first." });
    const many = Array.from({ length: 101 }, (_, index) => `ret_${index}`);
    expect((await bulkUpdateReturns(bulkForm({ intent: "tag", tagId: "tag_1" }, many))).error).toMatch(/up to 100/);
  });

  it("tags each return once and runs the tag automations", async () => {
    const result = await bulkUpdateReturns(bulkForm({ intent: "tag", tagId: "tag_1" }, [returnId, second, returnId]));
    expect(result).toEqual({ error: null, notice: "Tagged 2 returns Extension." });
    expect(effects.runTagChange).toHaveBeenCalledTimes(2);
    expect(await bulkUpdateReturns(bulkForm({ intent: "tag", tagId: "tag_1" }, [returnId]))).toEqual({ error: null, notice: "Those returns already had the Extension tag." });
  });

  it("assigns a preparer, notes it on each return and notifies them", async () => {
    const result = await bulkUpdateReturns(bulkForm({ intent: "assign", owner: "staff_2" }, [returnId, second]));
    expect(result).toEqual({ error: null, notice: "Assigned 2 returns to Robin Preparer." });
    expect(state.returns[returnId]).toMatchObject({ owner: "staff_2" });
    expect(state.messages.filter((message) => message.body === "Assigned preparer Robin Preparer.")).toHaveLength(2);
    expect(effects.notifyAssignment).toHaveBeenCalledTimes(2);
    expect(effects.syncReturn).toHaveBeenCalledTimes(2);
  });

  it("refuses an inactive preparer", async () => {
    state.profiles.staff_2 = { ...state.profiles.staff_2, staffStatus: "inactive" };
    expect(await bulkUpdateReturns(bulkForm({ intent: "assign", owner: "staff_2" }, [returnId]))).toEqual({ error: "Choose a staff member." });
  });

  it("reports returns that changed while the staff member was working", async () => {
    state.staleIds.add(second);
    const result = await bulkUpdateReturns(bulkForm({ intent: "assign", owner: "staff_2" }, [returnId, second]));
    expect(result.error).toBe("Assigned 1 return to Robin Preparer. 1 return changed while you were working. Refresh and try those again.");
  });
});
