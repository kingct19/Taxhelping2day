import type Stripe from "stripe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultFeeSchedule } from "@/lib/fee-schedule";
import { engagementFeeFromLink, engagementFeeLabel } from "@/lib/engagement-fee";
import type { StripeConfig } from "@/lib/integrations/config";
import { createMemoryRepository, type IntegrationsRepository } from "@/lib/integrations/repository";
import { handleEngagementFeeInvoice, refundStripeEngagementFee as refundEngagementFee, stripeFeeLink } from "@/lib/integrations/stripe-engagement-fee";

async function readEngagementFee(profileId: string) {
  const link = await stripeFeeLink(profileId);
  return link ? engagementFeeFromLink(link) : null;
}

const holder = vi.hoisted(() => ({
  repo: null as IntegrationsRepository | null,
  balance: -15000,
  payments: [] as unknown[],
  calls: [] as { method: string; args: unknown[] }[],
}));

vi.mock("@/lib/integrations/repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/integrations/repository")>();
  return { ...actual, getIntegrations: () => holder.repo };
});

vi.mock("@/lib/integrations/stripe-connect", () => ({
  stripeConfig: async () => ({ accountId: "acct_1", daysUntilDue: 15 }),
}));

vi.mock("@/lib/store", async () => {
  const fees = await import("@/lib/fee-schedule");
  return { getStore: () => ({ getFilingCatalog: async () => ({ rates: fees.defaultFeeSchedule() }) }) };
});

vi.mock("@/lib/integrations/stripe-client", () => {
  const record = (method: string) => async (...args: unknown[]) => {
    holder.calls.push({ method, args });
    return {};
  };
  return {
    stripeErrorMessage: (_error: unknown, fallback: string) => fallback,
    stripeClient: () => ({
      customers: {
        retrieve: async () => ({ id: "cus_1", balance: holder.balance }),
        createBalanceTransaction: record("balance"),
      },
      invoicePayments: { list: async () => ({ data: holder.payments }) },
      refunds: { create: record("refund") },
    }),
  };
});

const config = { accountId: "acct_1", daysUntilDue: 15 } as StripeConfig;

function paidInvoice(): Stripe.Invoice {
  return { id: "in_fee", amount_paid: 15000, metadata: { purpose: "engagement-fee" } } as unknown as Stripe.Invoice;
}

async function sentFee() {
  await holder.repo!.saveLink({
    provider: "stripe",
    purpose: "engagement-fee",
    profileId: "client-1",
    returnId: null,
    subjectId: "client-1",
    externalId: "in_fee",
    meta: { accountId: "acct_1", customerId: "cus_1", status: "sent", amountCents: 15000, paidCents: 0, refundedCents: 0, paymentUrl: "https://pay" },
  });
}

beforeEach(() => {
  holder.repo = createMemoryRepository();
  holder.balance = -15000;
  holder.payments = [{ status: "paid", payment: { payment_intent: "pi_1" } }];
  holder.calls = [];
});

describe("engagement fee payment", () => {
  it("credits the paid fee to the customer balance once", async () => {
    await sentFee();
    expect(await handleEngagementFeeInvoice(config, "invoice.paid", paidInvoice())).toBe(true);
    await handleEngagementFeeInvoice(config, "invoice.paid", paidInvoice());
    const credits = holder.calls.filter((call) => call.method === "balance");
    expect(credits).toHaveLength(1);
    expect(credits[0].args[0]).toBe("cus_1");
    expect(credits[0].args[1]).toMatchObject({ amount: -15000, currency: "usd" });
    expect(await readEngagementFee("client-1")).toMatchObject({ status: "paid", paidCents: 15000 });
  });

  it("leaves service invoices to the regular handler", async () => {
    const service = { id: "in_service", amount_paid: 50000, metadata: { returnId: "r1" } } as unknown as Stripe.Invoice;
    expect(await handleEngagementFeeInvoice(config, "invoice.paid", service)).toBe(false);
  });
});

describe("engagement fee refund", () => {
  async function paidFee() {
    await sentFee();
    await handleEngagementFeeInvoice(config, "invoice.paid", paidInvoice());
    holder.calls = [];
  }

  it("refunds all but the cancellation charge and removes the credit", async () => {
    await paidFee();
    await refundEngagementFee("client-1");
    const refund = holder.calls.find((call) => call.method === "refund");
    expect(refund?.args[0]).toMatchObject({ payment_intent: "pi_1", amount: 13500 });
    expect(holder.calls.find((call) => call.method === "balance")?.args[1]).toMatchObject({ amount: 15000 });
    const fee = await readEngagementFee("client-1");
    expect(fee).toMatchObject({ status: "refunded", refundedCents: 13500 });
    expect(engagementFeeLabel(fee!)).toContain("$15.00 was kept");
  });

  it("keeps the fee once a service invoice has used the credit", async () => {
    await paidFee();
    holder.balance = 0;
    await refundEngagementFee("client-1");
    expect(holder.calls).toHaveLength(0);
    expect(await readEngagementFee("client-1")).toMatchObject({ status: "paid" });
  });

  it("asks staff to refund by hand when Stripe has no payment to refund", async () => {
    await paidFee();
    holder.payments = [];
    await refundEngagementFee("client-1");
    expect(holder.calls).toHaveLength(0);
    const pushes = await holder.repo!.listPushes();
    expect(pushes.find((push) => push.action === "engagement-fee-refund")).toMatchObject({ status: "failed" });
  });

  it("does nothing for an unpaid fee", async () => {
    await sentFee();
    await refundEngagementFee("client-1");
    expect(holder.calls).toHaveLength(0);
  });
});

describe("engagement fee display", () => {
  it("reads stored state and labels it", () => {
    const fee = engagementFeeFromLink({ provider: "stripe", purpose: "engagement-fee", profileId: "c", returnId: null, subjectId: "c", externalId: "in", meta: { status: "sent", amountCents: defaultFeeSchedule().engagementFee } });
    expect(engagementFeeLabel(fee)).toBe("Engagement fee of $150.00 sent and not paid yet.");
    const due = engagementFeeFromLink({ provider: "quickbooks", purpose: "engagement-fee", profileId: "c", returnId: null, subjectId: "c", externalId: "9", meta: { status: "refund_due", paidCents: 15000, refundedCents: 13500 } });
    expect(engagementFeeLabel(due)).toContain("Refund $135.00 in QuickBooks and keep $15.00");
  });
});
