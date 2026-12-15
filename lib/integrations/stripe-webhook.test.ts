import type Stripe from "stripe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IntegrationsRepository } from "@/lib/integrations/repository";
import type { Invoice } from "@/lib/types";

const state = vi.hoisted(() => ({
  repo: null as IntegrationsRepository | null,
  invoices: [] as Invoice[],
  saved: [] as { id?: string; status: string }[],
  live: null as Record<string, unknown> | null,
  failSave: false,
  removedWebhooks: [] as string[],
}));

vi.mock("@/lib/integrations/stripe-invoicing", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/integrations/stripe-invoicing")>();
  return { ...actual, readStripeInvoice: async () => actual.stripeInvoiceState(state.live as unknown as Stripe.Invoice) };
});

vi.mock("@/lib/integrations/repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/integrations/repository")>();
  return { ...actual, getIntegrations: () => state.repo };
});

vi.mock("@/lib/integrations/stripe-connect", () => ({
  stripeConfig: async () => ({ accountId: "acct_firm", livemode: false, daysUntilDue: 14, webhookEndpointId: "we_firm" }),
  removeStripeWebhook: async (id: string) => {
    state.removedWebhooks.push(id);
  },
  requireStripeAccount: async () => ({ accountId: "acct_firm", livemode: false, daysUntilDue: 14 }),
  stripeDashboardUrl: () => "https://dashboard.stripe.com/acct_firm/test",
}));

vi.mock("@/lib/integrations/sync", () => ({ attempt: async (_target: unknown, work: () => Promise<void>) => work() }));

vi.mock("@/lib/store", () => ({
  getStore: () => ({
    listInvoices: async () => state.invoices,
    saveInvoice: async (invoice: { id?: string; status: string }) => {
      if (state.failSave) throw new Error("database down");
      state.saved.push(invoice);
    },
  }),
}));

const { createMemoryRepository } = await import("@/lib/integrations/repository");
const { handleStripeEvent } = await import("@/lib/integrations/stripe-billing");

function invoiceEvent(type: string, overrides: Partial<Stripe.Invoice> = {}, account = "acct_firm", id = "evt_1"): Stripe.Event {
  const object = { id: "in_1", status: "paid", amount_remaining: 0, hosted_invoice_url: "https://invoice.stripe.com/i/x", ...overrides };
  state.live = object;
  return { id, type, account, data: { object } } as unknown as Stripe.Event;
}

beforeEach(async () => {
  state.repo = createMemoryRepository();
  state.invoices = [{ id: "inv_portal", returnId: "ret_1", amountCents: 25000, status: "sent", instructions: "", lines: [] } as unknown as Invoice];
  state.saved = [];
  state.failSave = false;
  state.removedWebhooks = [];
  await state.repo.writeConnection({ provider: "stripe", token: null, refresh: null, expiresAt: null, accountLabel: "Firm", config: { accountId: "acct_firm" }, updatedAt: "" });
  await state.repo.saveLink({
    provider: "stripe",
    purpose: "invoice",
    profileId: "prof_1",
    returnId: "ret_1",
    subjectId: "inv_portal",
    externalId: "in_1",
    meta: { accountId: "acct_firm", status: "open" },
  });
});

describe("Stripe webhook events", () => {
  it("marks the portal invoice paid once and ignores the replay", async () => {
    expect(await handleStripeEvent(invoiceEvent("invoice.paid"))).toBe("processed");
    expect(state.saved).toEqual([expect.objectContaining({ id: "inv_portal", status: "paid" })]);
    expect(await handleStripeEvent(invoiceEvent("invoice.paid"))).toBe("duplicate");
    expect(state.saved).toHaveLength(1);
    const link = await state.repo!.findLink("stripe", "invoice", "inv_portal");
    expect(link?.meta.status).toBe("paid");
  });

  it("trusts the invoice Stripe returns over the event body", async () => {
    const event = invoiceEvent("invoice.paid");
    state.live = { id: "in_1", status: "open", amount_remaining: 25000 };
    expect(await handleStripeEvent(event)).toBe("processed");
    expect(state.saved).toHaveLength(0);
  });

  it("lets Stripe retry an event that failed to process", async () => {
    state.failSave = true;
    await expect(handleStripeEvent(invoiceEvent("invoice.paid"))).rejects.toThrow("database down");
    state.failSave = false;
    expect(await handleStripeEvent(invoiceEvent("invoice.paid"))).toBe("processed");
    expect(state.saved).toHaveLength(1);
  });

  it("ignores events from another Stripe account", async () => {
    expect(await handleStripeEvent(invoiceEvent("invoice.paid", {}, "acct_other"))).toBe("ignored");
    expect(state.saved).toHaveLength(0);
  });

  it("flags a failed payment on the return", async () => {
    await handleStripeEvent(invoiceEvent("invoice.payment_failed", { status: "open", amount_remaining: 25000 }));
    expect(state.saved).toHaveLength(0);
    const pushes = await state.repo!.listPushes();
    expect(pushes).toEqual([expect.objectContaining({ provider: "stripe", action: "invoice-payment", status: "failed", returnId: "ret_1" })]);
  });

  it("drops the connection when the firm deauthorizes the app", async () => {
    const event = { id: "evt_deauth", type: "account.application.deauthorized", account: "acct_firm", data: { object: {} } } as unknown as Stripe.Event;
    expect(await handleStripeEvent(event)).toBe("processed");
    expect(await state.repo!.readConnection("stripe")).toBeNull();
    expect(state.removedWebhooks).toEqual(["we_firm"]);
  });
});
