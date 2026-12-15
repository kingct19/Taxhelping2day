import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
type Filter = { key: string; value: unknown; equal: boolean };

const state = vi.hoisted(() => ({
  tables: {} as Record<string, Row[]>,
  uploads: [] as string[],
  submission: null as null | Record<string, unknown>,
  pdf: "%PDF-1.7 signed",
  signatures: [] as Row[],
  messages: [] as Row[],
  documents: [] as Row[],
  authorizations: [] as Row[],
}));

function query(table: string) {
  const filters: Filter[] = [];
  let patch: Row | null = null;
  let returning = false;
  const rows = () => (state.tables[table] ?? []).filter((row) => filters.every((filter) => (row[filter.key] === filter.value) === filter.equal));
  const run = () => {
    const matched = rows();
    if (patch) for (const row of matched) Object.assign(row, patch);
    return { data: patch && !returning ? null : matched.map((row) => ({ ...row })), error: null };
  };
  const builder = {
    select() {
      if (patch) returning = true;
      return builder;
    },
    update(next: Row) {
      patch = next;
      return builder;
    },
    eq(key: string, value: unknown) {
      filters.push({ key, value, equal: true });
      return builder;
    },
    neq(key: string, value: unknown) {
      filters.push({ key, value, equal: false });
      return builder;
    },
    async maybeSingle() {
      const row = rows()[0];
      return { data: row ? { ...row } : null, error: null };
    },
    then(resolve: (value: ReturnType<typeof run>) => unknown, reject?: (error: unknown) => unknown) {
      return Promise.resolve().then(run).then(resolve, reject);
    },
  };
  return builder;
}

const fakeDb = {
  from: query,
  storage: {
    from: () => ({
      upload: async (path: string) => {
        state.uploads.push(path);
        return { error: null };
      },
    }),
  },
};

const sideEffects = vi.hoisted(() => ({
  runDocumentsReady: vi.fn(async () => undefined),
  runEfileSigned: vi.fn(async () => undefined),
  notifyClientActivity: vi.fn(async () => undefined),
  draftEngagementInvoice: vi.fn(async () => undefined),
  syncSignature: vi.fn(async () => undefined),
  syncDocument: vi.fn(async () => undefined),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/signing-local", () => ({ localPacketDb: () => fakeDb }));
vi.mock("@/lib/monitoring", () => ({ reportError: () => undefined }));
vi.mock("@/lib/practice-smartdocs", () => ({ bothPartyDocuments: [] }));
vi.mock("@/lib/automation-run", () => ({ runDocumentsReady: sideEffects.runDocumentsReady, runEfileSigned: sideEffects.runEfileSigned }));
vi.mock("@/lib/notifications", () => ({ notifyClientActivity: sideEffects.notifyClientActivity }));
vi.mock("@/lib/integrations/invoicing", () => ({ draftEngagementInvoice: sideEffects.draftEngagementInvoice }));
vi.mock("@/lib/integrations/sync", () => ({ syncSignature: sideEffects.syncSignature, syncDocument: sideEffects.syncDocument }));
vi.mock("@/lib/provider-fetch", () => ({
  fileTransferTimeoutMs: 1000,
  providerFetch: async (input: string | URL) => {
    const url = String(input);
    if (url.startsWith("https://api.docuseal.com/submissions/")) return new Response(JSON.stringify(state.submission), { status: 200 });
    return new Response(state.pdf, { status: 200 });
  },
}));

const returnId = "11111111-1111-4111-8111-111111111111";
const packetId = "22222222-2222-4222-8222-222222222222";
const taxReturn = { id: returnId, profileId: "client_1", taxYear: 2025, entity: "individual", returnVersion: 2, services: ["tax_return"], desk: {}, archivedAt: null };

vi.mock("@/lib/store", () => ({
  getStore: () => ({
    getReturn: async (id: string) => (id === returnId ? taxReturn : null),
    listMessages: async () => state.messages,
    addMessage: async (message: Row) => {
      state.messages.push(message);
    },
    listSignatures: async () => state.signatures,
    addSignature: async (signature: Row) => {
      const saved = { id: `sig_${state.signatures.length + 1}`, ...signature };
      state.signatures.push(saved);
      return saved;
    },
    listTeamReturns: async () => [taxReturn],
    updateWorkflow: async () => undefined,
    listAuthorizations: async () => state.authorizations,
    saveAuthorization: async (row: Row) => {
      state.authorizations = state.authorizations.map((item) => (item.id === row.id ? row : item));
    },
    addDocument: async (document: Row) => {
      const saved = { id: `doc_${state.documents.length + 1}`, ...document };
      state.documents.push(saved);
      return saved;
    },
  }),
}));

const { syncSubmission } = await import("@/lib/docuseal");

function poaSubmission(overrides: Row = {}) {
  return {
    id: 501,
    status: "completed",
    submitters: [{ email: "Client@Example.com", status: "completed", external_id: packetId, completed_at: "2026-02-01T00:00:00.000Z" }],
    documents: [{ name: "Form 2848", url: "https://docuseal.com/file/2848.pdf" }],
    audit_log_url: "https://docuseal.com/file/audit.pdf",
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("DOCUSEAL_ENGAGEMENT_TEMPLATE_ID", "");
  state.tables = {
    signing_packets: [{ id: packetId, return_id: returnId, recipient: "client@example.com", status: "sent", submission_id: null, template_ref: "tpl_poa", template_id: 9 }],
    signing_templates: [{ id: "tpl_poa", kind: "poa_spouse" }],
  };
  state.uploads = [];
  state.signatures = [];
  state.messages = [];
  state.documents = [];
  state.pdf = "%PDF-1.7 signed";
  state.authorizations = [];
  state.submission = poaSubmission();
});

describe("POA completion", () => {
  it("stores the signed files, records the 2848 signature and tells the client", async () => {
    await syncSubmission(501);
    expect(state.uploads).toEqual([`packets/${packetId}/0.pdf`, `packets/${packetId}/1.pdf`]);
    expect(state.signatures).toEqual([expect.objectContaining({ profileId: "client_1", kind: "poa_spouse", ip: "docuseal" })]);
    expect(state.messages).toEqual([expect.objectContaining({ returnId, body: "Signed Form 2848 as the spouse." })]);
    expect(sideEffects.notifyClientActivity).toHaveBeenCalledWith(expect.objectContaining({ activity: "signed", what: "Form 2848 as the spouse" }));
    expect(state.tables.signing_packets[0]).toMatchObject({ status: "completed", submission_id: 501 });
    expect(sideEffects.draftEngagementInvoice).not.toHaveBeenCalled();
  });

  it("processes a completed packet only once when the webhook repeats", async () => {
    await syncSubmission(501);
    await syncSubmission(501);
    expect(state.signatures).toHaveLength(1);
  });

  it("ignores a submission whose signer is not the packet recipient", async () => {
    state.submission = poaSubmission({ submitters: [{ email: "someone@else.com", status: "completed", external_id: packetId }] });
    await syncSubmission(501);
    expect(state.signatures).toHaveLength(0);
    expect(state.tables.signing_packets[0]).toMatchObject({ status: "sent" });
  });

  it("only tracks progress until the packet is complete", async () => {
    state.submission = poaSubmission({ status: "pending" });
    await syncSubmission(501);
    expect(state.signatures).toHaveLength(0);
    expect(state.tables.signing_packets[0]).toMatchObject({ status: "pending", submission_id: 501 });
  });

  it("releases the claim when the signed file is not a PDF, so a retry can finish", async () => {
    state.pdf = "<html>not a pdf</html>";
    await expect(syncSubmission(501)).rejects.toThrow("Expected a PDF.");
    expect(state.tables.signing_packets[0]).toMatchObject({ status: "sent" });
    expect(state.signatures).toHaveLength(0);
  });
});

describe("spouse 8879 through DocuSeal", () => {
  const key = `efile:${returnId}:spouse:2`;

  function spouseRow(overrides: Row = {}) {
    return { id: "auth_spouse", returnId, signer: "spouse", returnVersion: 2, status: "needed", method: "", evidence: "DocuSeal submission 777 sent to spouse@example.com.", ...overrides };
  }

  function spouseSubmission(overrides: Row = {}) {
    return {
      id: 777,
      status: "completed",
      submitters: [{ email: "Spouse@Example.com", external_id: key, completed_at: "2026-03-01T00:00:00.000Z" }],
      documents: [{ name: "8879", url: "https://docuseal.com/file/8879.pdf" }],
      ...overrides,
    };
  }

  it("saves the signed 8879 and marks the spouse's authorization signed", async () => {
    state.authorizations = [spouseRow()];
    state.submission = spouseSubmission();
    await syncSubmission(777);
    expect(state.documents).toEqual([expect.objectContaining({ returnId, contentType: "application/pdf" })]);
    expect(state.authorizations[0]).toMatchObject({ status: "signed", method: "docuseal", signedAt: "2026-03-01T00:00:00.000Z" });
    expect(sideEffects.runEfileSigned).toHaveBeenCalledWith(returnId);
  });

  it("ignores a link sent for an older return version", async () => {
    state.authorizations = [spouseRow({ returnVersion: 3 })];
    state.submission = spouseSubmission();
    await syncSubmission(777);
    expect(state.documents).toHaveLength(0);
    expect(sideEffects.runEfileSigned).not.toHaveBeenCalled();
  });

  it("ignores a signer who is not the email the link was sent to", async () => {
    state.authorizations = [spouseRow()];
    state.submission = spouseSubmission({ submitters: [{ email: "taxpayer@example.com", external_id: key }] });
    await syncSubmission(777);
    expect(state.authorizations[0]).toMatchObject({ status: "needed" });
  });

  it("does not double-sign an authorization that is already signed", async () => {
    state.authorizations = [spouseRow({ status: "signed" })];
    state.submission = spouseSubmission();
    await syncSubmission(777);
    expect(state.documents).toHaveLength(0);
  });
});
