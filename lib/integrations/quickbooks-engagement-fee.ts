import { engagementFeeFromLink, engagementFeePurpose } from "@/lib/engagement-fee";
import { engagementRefundCents } from "@/lib/fee-schedule";
import {
  applyCreditMemo,
  createCreditMemo,
  deleteCreditMemo,
  quickBooksConfig,
  readCreditMemo,
  readInvoiceBalance,
  sendQuickBooksInvoice,
  upsertDraftInvoice,
} from "@/lib/integrations/quickbooks";
import { companyLinks, forCompany } from "@/lib/integrations/quickbooks-links";
import { getIntegrations, type IntegrationLink } from "@/lib/integrations/repository";
import { dollarsFromCents } from "@/lib/integrations/rules";
import { attempt, syncClient } from "@/lib/integrations/sync";
import { getStore } from "@/lib/store";

function cents(dollars: number): number {
  return Math.round(dollars * 100);
}

async function realmId(): Promise<string | null> {
  return (await quickBooksConfig())?.realmId || null;
}

export async function quickBooksFeeLink(profileId: string): Promise<IntegrationLink | null> {
  const realm = await realmId();
  if (!realm) return null;
  return forCompany(await getIntegrations().findLink("quickbooks", engagementFeePurpose, profileId), realm);
}

export async function sendQuickBooksEngagementFee(profileId: string, amountCents: number): Promise<void> {
  const config = await quickBooksConfig();
  if (!config?.realmId) return;
  const realm = config.realmId;
  const existing = await quickBooksFeeLink(profileId);
  if (existing?.meta.emailed === true) return;
  const profile = await getStore().getProfile(profileId);
  if (!profile || profile.role !== "client" || !profile.email) return;
  await attempt({ provider: "quickbooks", action: "engagement-fee", profileId, returnId: null, subjectId: profileId }, async () => {
    const repo = getIntegrations();
    let link = existing;
    if (!link) {
      if (!config.itemId) throw new Error("Choose the QuickBooks service item in Settings.");
      await syncClient(profileId);
      const customer = forCompany(await repo.findLink("quickbooks", "customer", profileId), realm);
      if (!customer) throw new Error("QuickBooks has no customer for this client yet.");
      const saved = await upsertDraftInvoice({
        realmId: realm,
        customerId: customer.externalId,
        itemId: config.itemId,
        email: profile.email,
        lines: [{ amount: dollarsFromCents(amountCents), description: "Engagement fee" }],
        invoiceId: null,
        syncToken: null,
      });
      link = {
        provider: "quickbooks",
        purpose: engagementFeePurpose,
        profileId,
        returnId: null,
        subjectId: profileId,
        externalId: saved.id,
        meta: { realmId: realm, customerId: customer.externalId, status: "sent", emailed: false, amountCents, paidCents: 0, refundedCents: 0 },
      };
      await repo.saveLink(link);
    }
    await sendQuickBooksInvoice(realm, link.externalId, profile.email);
    const balance = await readInvoiceBalance(realm, link.externalId);
    await repo.saveLink({ ...link, meta: { ...link.meta, emailed: true, paymentUrl: balance.paymentUrl ?? "" } });
  });
}

export async function refreshQuickBooksEngagementFees(): Promise<void> {
  const config = await quickBooksConfig();
  if (!config?.realmId) return;
  const repo = getIntegrations();
  const waiting = companyLinks(await repo.listLinks("quickbooks", engagementFeePurpose), config.realmId).filter((link) => link.meta.status === "sent" && link.meta.emailed === true);
  for (const link of waiting) {
    await attempt({ provider: "quickbooks", action: "engagement-fee-credit", profileId: link.profileId, returnId: null, subjectId: link.subjectId }, async () => {
      const balance = await readInvoiceBalance(config.realmId, link.externalId);
      if (balance.total <= 0 || balance.balance > 0) return;
      if (!config.itemId) throw new Error("Choose the QuickBooks service item in Settings.");
      const customerId = typeof link.meta.customerId === "string" ? link.meta.customerId : "";
      const paidCents = cents(balance.total);
      const creditMemoId = await createCreditMemo({
        realmId: config.realmId,
        customerId,
        itemId: config.itemId,
        amount: balance.total,
        description: "Engagement fee credit toward the first service invoice",
      });
      await repo.saveLink({ ...link, meta: { ...link.meta, status: "paid", paidCents, creditMemoId } });
    });
  }
}

export async function applyQuickBooksEngagementCredit(profileId: string, invoiceId: string): Promise<void> {
  const link = await quickBooksFeeLink(profileId);
  const creditMemoId = typeof link?.meta.creditMemoId === "string" ? link.meta.creditMemoId : "";
  const realm = await realmId();
  if (!link || !realm || link.meta.status !== "paid" || !creditMemoId) return;
  await attempt({ provider: "quickbooks", action: "engagement-fee-apply", profileId, returnId: null, subjectId: invoiceId }, async () => {
    const memo = await readCreditMemo(realm, creditMemoId);
    if (!memo || memo.remaining <= 0) return;
    const invoice = await readInvoiceBalance(realm, invoiceId);
    const amount = Math.min(cents(memo.remaining), cents(invoice.balance));
    if (amount <= 0) return;
    await applyCreditMemo({ realmId: realm, customerId: memo.customerId, invoiceId, creditMemoId, amount: dollarsFromCents(amount) });
  });
}

export async function refundQuickBooksEngagementFee(profileId: string): Promise<void> {
  const link = await quickBooksFeeLink(profileId);
  const realm = await realmId();
  if (!link || !realm || link.meta.status !== "paid") return;
  const fee = engagementFeeFromLink(link);
  const creditMemoId = typeof link.meta.creditMemoId === "string" ? link.meta.creditMemoId : "";
  await attempt({ provider: "quickbooks", action: "engagement-fee-refund", profileId, returnId: null, subjectId: profileId }, async () => {
    const memo = creditMemoId ? await readCreditMemo(realm, creditMemoId) : null;
    if (!memo || cents(memo.remaining) < fee.paidCents) return;
    await deleteCreditMemo(realm, creditMemoId, memo.syncToken);
    const refundedCents = engagementRefundCents((await getStore().getFilingCatalog()).rates, fee.paidCents);
    await getIntegrations().saveLink({ ...link, meta: { ...link.meta, status: refundedCents > 0 ? "refund_due" : "refunded", refundedCents } });
  });
}

export async function markQuickBooksFeeRefunded(profileId: string): Promise<void> {
  const link = await quickBooksFeeLink(profileId);
  if (!link || link.meta.status !== "refund_due") throw new Error("There is no engagement fee refund waiting.");
  await getIntegrations().saveLink({ ...link, meta: { ...link.meta, status: "refunded" } });
}
