import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  provider: "stripe" as "stripe" | "quickbooks" | null,
  signatures: [] as { kind: string }[],
  invoiceStatus: "draft",
  sendStripeDraft: vi.fn(async () => {}),
  sendQuickBooksDraft: vi.fn(async () => {}),
}));

vi.mock("@/lib/integrations/invoicing-provider", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/integrations/invoicing-provider")>();
  return { ...actual, activeInvoicingProvider: async () => state.provider };
});

vi.mock("@/lib/integrations/stripe-billing", () => ({
  recordStripeOfflinePayment: vi.fn(),
  refreshStripeInvoice: vi.fn(),
  refreshStripeSent: vi.fn(),
  sendStripeDraft: state.sendStripeDraft,
  stripeCardOnFile: vi.fn(),
  stripeInvoiceUrl: vi.fn(),
  stripePaymentUrl: vi.fn(),
  syncStripeDraft: vi.fn(),
  withdrawStripe: vi.fn(),
}));

vi.mock("@/lib/integrations/quickbooks-invoicing", () => ({
  quickBooksInvoiceUrl: vi.fn(),
  quickBooksPaymentUrl: vi.fn(),
  refreshQuickBooksInvoice: vi.fn(),
  refreshQuickBooksSent: vi.fn(),
  sendQuickBooksDraft: state.sendQuickBooksDraft,
  syncQuickBooksDraft: vi.fn(),
}));

vi.mock("@/lib/integrations/sync", () => ({
  integrationAlerts: vi.fn(async () => []),
  syncClient: vi.fn(),
  syncDocument: vi.fn(),
  syncReturn: vi.fn(),
  syncSignature: vi.fn(),
}));

vi.mock("@/lib/store", () => ({
  getStore: () => ({
    listTeamReturns: async () => [{ id: "ret_1", profileId: "prof_1", desk: { letterServices: [] } }],
    getReturn: async (id: string) => (id === "ret_1" ? { id: "ret_1", profileId: "prof_1", desk: { letterServices: [] } } : null),
    listInvoices: async () => [{ id: "inv_1", returnId: "ret_1", amountCents: 25000, status: state.invoiceStatus, instructions: "", lines: [] }],
    getProfile: async () => ({ id: "prof_1", email: "client@example.com", name: "Client" }),
    listSignatures: async () => state.signatures,
  }),
}));

const { invoicingConflictMessage } = await import("@/lib/integrations/invoicing-provider");
const { deliverInvoice } = await import("@/lib/integrations/invoicing");

beforeEach(() => {
  state.provider = "stripe";
  state.signatures = [];
  state.invoiceStatus = "draft";
  state.sendStripeDraft.mockClear();
  state.sendQuickBooksDraft.mockClear();
});

describe("one invoicing account at a time", () => {
  it("blocks connecting the second invoicing provider", () => {
    expect(invoicingConflictMessage("stripe", "quickbooks")).toBe("Disconnect QuickBooks first. Only one invoicing account can be connected at a time.");
    expect(invoicingConflictMessage("quickbooks", "stripe")).toBe("Disconnect Stripe first. Only one invoicing account can be connected at a time.");
  });

  it("allows reconnecting the same provider and unrelated providers", () => {
    expect(invoicingConflictMessage("stripe", "stripe")).toBeNull();
    expect(invoicingConflictMessage("stripe", null)).toBeNull();
    expect(invoicingConflictMessage("google", "stripe")).toBeNull();
  });
});

describe("sending an invoice", () => {
  it("waits for the engagement letter", async () => {
    await expect(deliverInvoice("ret_1", "email")).rejects.toThrow("engagement letter");
    expect(state.sendStripeDraft).not.toHaveBeenCalled();
  });

  it("sends through the connected provider once the letter is signed", async () => {
    state.signatures = [{ kind: "engagement" }];
    await deliverInvoice("ret_1", "card");
    expect(state.sendStripeDraft).toHaveBeenCalledWith(expect.objectContaining({ returnId: "ret_1", profileId: "prof_1", mode: "card" }));
  });

  it("does not charge a card through QuickBooks", async () => {
    state.provider = "quickbooks";
    state.signatures = [{ kind: "engagement" }];
    await expect(deliverInvoice("ret_1", "card")).rejects.toThrow("Stripe");
    await deliverInvoice("ret_1", "email");
    expect(state.sendQuickBooksDraft).toHaveBeenCalledTimes(1);
  });

  it("refuses when nothing is connected", async () => {
    state.provider = null;
    await expect(deliverInvoice("ret_1", "email")).rejects.toThrow("Connect QuickBooks or Stripe");
  });
});
