import {
  quickBooksConfig,
  quickBooksInvoiceHref,
  readInvoiceBalance,
  sendQuickBooksInvoice,
  upsertDraftInvoice,
} from "@/lib/integrations/quickbooks";
import { applyQuickBooksEngagementCredit } from "@/lib/integrations/quickbooks-engagement-fee";
import { companyLinks, forCompany } from "@/lib/integrations/quickbooks-links";
import { getIntegrations, type IntegrationLink } from "@/lib/integrations/repository";
import { customerPayUrl, dollarsFromCents } from "@/lib/integrations/rules";
import { attempt, syncClient } from "@/lib/integrations/sync";
import { getStore } from "@/lib/store";
import type { Invoice } from "@/lib/types";

function quickBooksLines(invoice: { amountCents: number; lines: { label: string; amountCents: number; needsPrice: boolean }[] }, fallback: string) {
  const priced = invoice.lines.filter((line) => !line.needsPrice && line.amountCents > 0);
  if (priced.length === 0) return [{ amount: dollarsFromCents(invoice.amountCents), description: fallback }];
  return priced.map((line) => ({ amount: dollarsFromCents(line.amountCents), description: line.label }));
}

function subjectFor(invoices: Invoice[], invoice: Invoice, returnId: string): string {
  return invoices.some((row) => row.id !== invoice.id && row.status !== "draft") ? invoice.id : returnId;
}

export async function syncQuickBooksDraft(returnId: string): Promise<void> {
  const store = getStore();
  const item = await store.getReturn(returnId);
  const invoices = await store.listInvoices(returnId);
  const invoice = invoices.find((row) => row.status === "draft") ?? invoices.find((row) => row.status === "sent");
  const profile = item ? await store.getProfile(item.profileId) : null;
  if (!item || !invoice || !profile || invoice.status === "waived") return;
  const config = await quickBooksConfig();
  if (!config?.realmId) return;
  const subjectId = subjectFor(invoices, invoice, returnId);
  await attempt({ provider: "quickbooks", action: "invoice-draft", profileId: item.profileId, returnId, subjectId }, async () => {
    if (!config.itemId) throw new Error("Choose the QuickBooks service item in Settings.");
    await syncClient(item.profileId);
    const repo = getIntegrations();
    const customer = forCompany(await repo.findLink("quickbooks", "customer", item.profileId), config.realmId);
    if (!customer) throw new Error("QuickBooks has no customer for this client yet.");
    const existing = forCompany(await repo.findLink("quickbooks", "invoice", subjectId), config.realmId);
    const saved = await upsertDraftInvoice({
      realmId: config.realmId,
      customerId: customer.externalId,
      itemId: config.itemId,
      email: profile.email,
      lines: quickBooksLines(invoice, `${item.taxYear} ${item.entity}`),
      invoiceId: existing?.externalId ?? null,
      syncToken: typeof existing?.meta.syncToken === "string" ? existing.meta.syncToken : null,
    });
    const previousUrl = customerPayUrl(existing?.meta.paymentUrl);
    await repo.saveLink({
      provider: "quickbooks",
      purpose: "invoice",
      profileId: item.profileId,
      returnId,
      subjectId,
      externalId: saved.id,
      meta: { realmId: config.realmId, syncToken: saved.syncToken, portalInvoiceId: invoice.id, ...(previousUrl ? { paymentUrl: previousUrl } : {}) },
    });
  });
}

export async function sendQuickBooksDraft(input: { returnId: string; profileId: string; email: string; invoice: Invoice; invoices: Invoice[] }): Promise<void> {
  const config = await quickBooksConfig();
  if (!config?.realmId) throw new Error("QuickBooks is not connected.");
  await syncQuickBooksDraft(input.returnId);
  const subjectId = subjectFor(input.invoices, input.invoice, input.returnId);
  const link = forCompany(await getIntegrations().findLink("quickbooks", "invoice", subjectId), config.realmId);
  if (!link) throw new Error("QuickBooks does not have a draft invoice yet.");
  await applyQuickBooksEngagementCredit(input.profileId, link.externalId);
  try {
    await sendQuickBooksInvoice(config.realmId, link.externalId, input.email);
    await quickBooksPaymentUrl(input.returnId);
    await getStore().saveInvoice({ id: input.invoice.id, returnId: input.returnId, amountCents: input.invoice.amountCents, status: "sent", instructions: input.invoice.instructions, lines: input.invoice.lines });
    await getIntegrations().savePush({ provider: "quickbooks", action: "invoice-send", profileId: input.profileId, returnId: input.returnId, subjectId, status: "sent", error: "" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "QuickBooks could not send the invoice.";
    await getIntegrations().savePush({ provider: "quickbooks", action: "invoice-send", profileId: input.profileId, returnId: input.returnId, subjectId, status: "failed", error: message });
    throw new Error(message);
  }
}

export async function refreshQuickBooksInvoice(returnId: string): Promise<void> {
  const config = await quickBooksConfig();
  if (!config?.realmId) return;
  const links = companyLinks(await getIntegrations().listLinks("quickbooks", "invoice"), config.realmId).filter((row) => row.returnId === returnId);
  const invoices = await getStore().listInvoices(returnId);
  for (const link of links) {
    const invoice = invoices.find((row) => row.id === link.meta.portalInvoiceId) ?? invoices.find(() => link.subjectId === returnId);
    if (!invoice || invoice.status === "waived" || invoice.status === "paid") continue;
    const balance = await readInvoiceBalance(config.realmId, link.externalId);
    if (balance.paymentUrl) await saveQuickBooksPaymentUrl(link, balance.paymentUrl);
    if (balance.emailed && balance.balance === 0) {
      await getStore().saveInvoice({ id: invoice.id, returnId, amountCents: invoice.amountCents, status: "paid", instructions: invoice.instructions, lines: invoice.lines });
    }
  }
}

export async function refreshQuickBooksSent(): Promise<void> {
  const links = await getIntegrations().listLinks("quickbooks", "invoice");
  for (const link of links) {
    if (!link.returnId) continue;
    try {
      await refreshQuickBooksInvoice(link.returnId);
    } catch (error) {
      console.error(error);
    }
  }
}

export async function quickBooksPaymentUrl(returnId: string): Promise<string | null> {
  const config = await quickBooksConfig();
  if (!config?.realmId) return null;
  const links = companyLinks(await getIntegrations().listLinks("quickbooks", "invoice"), config.realmId).filter((link) => link.returnId === returnId);
  const link = links.find((item) => typeof item.meta.portalInvoiceId === "string") ?? links[0];
  if (!link) return null;
  const cached = customerPayUrl(link.meta.paymentUrl);
  if (cached) return cached;
  try {
    const balance = await readInvoiceBalance(config.realmId, link.externalId);
    if (!balance.paymentUrl) return null;
    await saveQuickBooksPaymentUrl(link, balance.paymentUrl);
    return balance.paymentUrl;
  } catch (error) {
    console.error(error);
    return null;
  }
}

async function saveQuickBooksPaymentUrl(link: IntegrationLink, paymentUrl: string): Promise<void> {
  if (link.meta.paymentUrl === paymentUrl) return;
  await getIntegrations().saveLink({ ...link, provider: "quickbooks", meta: { ...link.meta, paymentUrl } });
}

export async function quickBooksInvoiceUrl(returnId: string): Promise<string | null> {
  const config = await quickBooksConfig();
  if (!config?.realmId) return null;
  const link = forCompany(await getIntegrations().findLink("quickbooks", "invoice", returnId), config.realmId);
  if (!link) return null;
  return quickBooksInvoiceHref(link.externalId, config.realmId);
}
