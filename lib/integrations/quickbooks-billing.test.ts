import { beforeEach, describe, expect, it, vi } from "vitest";
import { engagementFeeFromLink } from "@/lib/engagement-fee";
import {
  applyQuickBooksEngagementCredit,
  markQuickBooksFeeRefunded,
  quickBooksFeeLink,
  refreshQuickBooksEngagementFees,
  refundQuickBooksEngagementFee,
  sendQuickBooksEngagementFee,
} from "@/lib/integrations/quickbooks-engagement-fee";
import {
  changeQuickBooksSubscription,
  nextBillingDate,
  refreshQuickBooksSubscription,
  startQuickBooksSubscription,
} from "@/lib/integrations/quickbooks-subscriptions";
import { createMemoryRepository, type IntegrationsRepository } from "@/lib/integrations/repository";

const qb = vi.hoisted(() => ({
  repo: null as IntegrationsRepository | null,
  invoices: new Map<string, { balance: number; total: number }>(),
  memos: new Map<string, { remaining: number; total: number }>(),
  recurring: new Map<string, { active: boolean; startDate: string; amount: number }>(),
  sent: [] as string[],
  applied: [] as { invoiceId: string; creditMemoId: string; amount: number }[],
  failSend: false,
  next: 100,
}));

vi.mock("@/lib/integrations/repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/integrations/repository")>();
  return { ...actual, getIntegrations: () => qb.repo };
});

vi.mock("@/lib/integrations/sync", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/integrations/sync")>();
  return { ...actual, syncClient: async () => undefined };
});

vi.mock("@/lib/store", async () => {
  const fees = await import("@/lib/fee-schedule");
  return {
    getStore: () => ({
      getProfile: async (id: string) => ({ id, role: "client", email: "lee@example.com", name: "Lee" }),
      getFilingCatalog: async () => ({ rates: fees.defaultFeeSchedule() }),
    }),
  };
});

vi.mock("@/lib/integrations/quickbooks", () => {
  const id = () => String(qb.next++);
  return {
    quickBooksConfig: async () => ({ realmId: "realm-1", itemId: "item-1", itemName: "Services" }),
    upsertDraftInvoice: async (input: { lines: { amount: number }[] }) => {
      const invoiceId = id();
      const total = input.lines.reduce((sum, line) => sum + line.amount, 0);
      qb.invoices.set(invoiceId, { balance: total, total });
      return { id: invoiceId, syncToken: "0" };
    },
    sendQuickBooksInvoice: async (_realm: string, invoiceId: string) => {
      if (qb.failSend) throw new Error("QuickBooks is down.");
      qb.sent.push(invoiceId);
    },
    readInvoiceBalance: async (_realm: string, invoiceId: string) => ({ ...qb.invoices.get(invoiceId)!, emailed: true, paymentUrl: `https://pay/${invoiceId}` }),
    createCreditMemo: async (input: { amount: number }) => {
      const memoId = id();
      qb.memos.set(memoId, { remaining: input.amount, total: input.amount });
      return memoId;
    },
    readCreditMemo: async (_realm: string, memoId: string) => {
      const memo = qb.memos.get(memoId);
      return memo ? { ...memo, syncToken: "0", customerId: "cust-1" } : null;
    },
    deleteCreditMemo: async (_realm: string, memoId: string) => {
      qb.memos.delete(memoId);
    },
    applyCreditMemo: async (input: { invoiceId: string; creditMemoId: string; amount: number }) => {
      qb.applied.push({ invoiceId: input.invoiceId, creditMemoId: input.creditMemoId, amount: input.amount });
      qb.memos.get(input.creditMemoId)!.remaining -= input.amount;
      qb.invoices.get(input.invoiceId)!.balance -= input.amount;
    },
    createRecurringInvoice: async (input: { startDate: string; amount: number }) => {
      const scheduleId = id();
      qb.recurring.set(scheduleId, { active: true, startDate: input.startDate, amount: input.amount });
      return scheduleId;
    },
    readRecurringInvoice: async (_realm: string, scheduleId: string) => {
      const row = qb.recurring.get(scheduleId);
      return row ? { active: row.active, syncToken: "0" } : null;
    },
    deleteRecurringInvoice: async (_realm: string, scheduleId: string) => {
      qb.recurring.delete(scheduleId);
    },
  };
});

beforeEach(async () => {
  qb.repo = createMemoryRepository();
  qb.invoices.clear();
  qb.memos.clear();
  qb.recurring.clear();
  qb.sent = [];
  qb.applied = [];
  qb.failSend = false;
  await qb.repo.saveLink({ provider: "quickbooks", purpose: "customer", profileId: "client-1", returnId: null, subjectId: "client-1", externalId: "cust-1", meta: { realmId: "realm-1" } });
});

async function fee() {
  const link = await quickBooksFeeLink("client-1");
  return link ? engagementFeeFromLink(link) : null;
}

async function paidFee(): Promise<string> {
  await sendQuickBooksEngagementFee("client-1", 15000);
  const link = (await quickBooksFeeLink("client-1"))!;
  qb.invoices.get(link.externalId)!.balance = 0;
  await refreshQuickBooksEngagementFees();
  return String((await quickBooksFeeLink("client-1"))!.meta.creditMemoId);
}

describe("QuickBooks engagement fee", () => {
  it("emails one invoice per client", async () => {
    await sendQuickBooksEngagementFee("client-1", 15000);
    await sendQuickBooksEngagementFee("client-1", 15000);
    expect(qb.invoices.size).toBe(1);
    expect(qb.sent).toHaveLength(1);
    expect(await fee()).toMatchObject({ status: "sent", amountCents: 15000, paymentUrl: expect.stringContaining("https://pay/") });
  });

  it("resends the same invoice after a failed send instead of creating another", async () => {
    qb.failSend = true;
    await sendQuickBooksEngagementFee("client-1", 15000);
    expect(qb.sent).toHaveLength(0);
    qb.failSend = false;
    await sendQuickBooksEngagementFee("client-1", 15000);
    expect(qb.invoices.size).toBe(1);
    expect(qb.sent).toHaveLength(1);
  });

  it("creates a credit memo once the fee is paid", async () => {
    await sendQuickBooksEngagementFee("client-1", 15000);
    await refreshQuickBooksEngagementFees();
    expect(qb.memos.size).toBe(0);
    const memoId = await paidFee();
    await refreshQuickBooksEngagementFees();
    expect(qb.memos.size).toBe(1);
    expect(qb.memos.get(memoId)).toMatchObject({ remaining: 150 });
    expect(await fee()).toMatchObject({ status: "paid", paidCents: 15000 });
  });

  it("applies the credit to the first service invoice", async () => {
    const memoId = await paidFee();
    qb.invoices.set("svc-1", { balance: 100, total: 100 });
    await applyQuickBooksEngagementCredit("client-1", "svc-1");
    expect(qb.applied).toEqual([{ invoiceId: "svc-1", creditMemoId: memoId, amount: 100 }]);
    qb.invoices.set("svc-2", { balance: 400, total: 400 });
    await applyQuickBooksEngagementCredit("client-1", "svc-2");
    expect(qb.applied[1]).toEqual({ invoiceId: "svc-2", creditMemoId: memoId, amount: 50 });
    await applyQuickBooksEngagementCredit("client-1", "svc-2");
    expect(qb.applied).toHaveLength(2);
  });

  it("removes an unused credit on cancellation and asks staff to refund $135", async () => {
    const memoId = await paidFee();
    await refundQuickBooksEngagementFee("client-1");
    expect(qb.memos.has(memoId)).toBe(false);
    expect(await fee()).toMatchObject({ status: "refund_due", refundedCents: 13500 });
    await markQuickBooksFeeRefunded("client-1");
    expect(await fee()).toMatchObject({ status: "refunded" });
    await expect(markQuickBooksFeeRefunded("client-1")).rejects.toThrow();
  });

  it("keeps the fee once a service invoice has used the credit", async () => {
    const memoId = await paidFee();
    qb.invoices.set("svc-1", { balance: 500, total: 500 });
    await applyQuickBooksEngagementCredit("client-1", "svc-1");
    await refundQuickBooksEngagementFee("client-1");
    expect(qb.memos.has(memoId)).toBe(true);
    expect(await fee()).toMatchObject({ status: "paid" });
  });
});

describe("QuickBooks bookkeeping subscription", () => {
  it("bills on the next matching day of the month", () => {
    expect(nextBillingDate(15, new Date("2026-12-10T12:00:00Z"))).toBe("2026-12-15");
    expect(nextBillingDate(15, new Date("2026-12-15T12:00:00Z"))).toBe("2027-01-15");
    expect(nextBillingDate(28, new Date("2027-01-30T12:00:00Z"))).toBe("2027-02-28");
  });

  it("starts, changes from the next billing date, and notices a deleted schedule", async () => {
    const started = await startQuickBooksSubscription("client-1", "basic", 15000);
    expect(started).toMatchObject({ provider: "quickbooks", status: "active", amountCents: 15000 });
    expect(qb.recurring.get(started.externalId)).toMatchObject({ amount: 150, startDate: started.startedAt.slice(0, 10) });

    const changed = await changeQuickBooksSubscription(started, "mid", 30000);
    expect(qb.recurring.has(started.externalId)).toBe(false);
    expect(qb.recurring.get(changed.externalId)!.startDate > started.startedAt.slice(0, 10)).toBe(true);
    expect(await qb.repo!.readSubscription("client-1")).toMatchObject({ externalId: changed.externalId, tier: "mid", amountCents: 30000 });

    qb.recurring.delete(changed.externalId);
    await refreshQuickBooksSubscription(changed);
    expect(await qb.repo!.readSubscription("client-1")).toMatchObject({ status: "canceled" });
  });
});
