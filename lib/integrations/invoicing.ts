import { clientIntake } from "@/lib/client-intake";
import { billedKeys, mergeQuoteLines, quoteApprovalBlock, quoteLines, quoteTotal } from "@/lib/fee-schedule";
import { activeInvoicingProvider, invoicingProviderLabel, type BillingDesk, type InvoicingProvider } from "@/lib/integrations/invoicing-provider";
import {
  quickBooksInvoiceUrl,
  quickBooksPaymentUrl,
  refreshQuickBooksInvoice,
  refreshQuickBooksSent,
  sendQuickBooksDraft,
  syncQuickBooksDraft,
} from "@/lib/integrations/quickbooks-invoicing";
import {
  recordStripeOfflinePayment,
  refreshStripeInvoice,
  refreshStripeSent,
  sendStripeDraft,
  stripeCardOnFile,
  stripeInvoiceUrl,
  stripePaymentUrl,
  syncStripeDraft,
  withdrawStripe,
  type StripeDeliveryMode,
} from "@/lib/integrations/stripe-billing";
import { refreshBookkeepingSubscriptions } from "@/lib/integrations/bookkeeping-subscriptions";
import { refreshEngagementFees, sendEngagementFee } from "@/lib/integrations/engagement-fee";
import { getIntegrations } from "@/lib/integrations/repository";
import { integrationAlerts, syncClient, syncDocument, syncReturn, syncSignature } from "@/lib/integrations/sync";
import { getStore } from "@/lib/store";
import { subscriptionLive } from "@/lib/subscriptions";

export type DeliveryMode = StripeDeliveryMode;

export async function invoicingConnected(): Promise<boolean> {
  return (await activeInvoicingProvider()) !== null;
}

export async function syncInvoiceDraft(returnId: string): Promise<void> {
  try {
    const provider = await activeInvoicingProvider();
    if (!provider) return;
    switch (provider) {
      case "quickbooks":
        await syncQuickBooksDraft(returnId);
        return;
      case "stripe":
        await syncStripeDraft(returnId);
        return;
      default: {
        const exhaustive: never = provider;
        return exhaustive;
      }
    }
  } catch (error) {
    console.error(error);
  }
}

export async function deliverInvoice(returnId: string, mode: DeliveryMode): Promise<void> {
  const store = getStore();
  const item = await store.getReturn(returnId);
  const invoices = await store.listInvoices(returnId);
  const invoice = invoices.find((row) => row.status === "draft") ?? invoices.find((row) => row.status !== "waived" && row.status !== "paid");
  const profile = item ? await store.getProfile(item.profileId) : null;
  if (!item || !invoice || !profile) throw new Error("Return not found.");
  const provider = await activeInvoicingProvider();
  if (!provider) throw new Error("Connect QuickBooks or Stripe in Settings first.");
  if (invoice.status === "waived") throw new Error(`A waived fee is not sent to ${invoicingProviderLabel(provider)}.`);
  const letterSigned = (await store.listSignatures(item.profileId)).some((signature) => signature.kind === "engagement");
  if (invoice.lines.length > 0) {
    const block = quoteApprovalBlock(invoice.lines, item.desk.letterServices, letterSigned);
    if (block) throw new Error(block);
  } else if (!letterSigned) {
    throw new Error("The engagement letter has to be signed before this invoice is sent.");
  }
  switch (provider) {
    case "quickbooks":
      if (mode === "card") throw new Error("Charging a card on file needs Stripe.");
      await sendQuickBooksDraft({ returnId, profileId: item.profileId, email: profile.email, invoice, invoices });
      return;
    case "stripe":
      await sendStripeDraft({ returnId, profileId: item.profileId, invoice, mode });
      return;
    default: {
      const exhaustive: never = provider;
      return exhaustive;
    }
  }
}

export async function withdrawInvoice(returnId: string, invoiceId: string): Promise<void> {
  try {
    const provider = await activeInvoicingProvider();
    if (!provider) return;
    switch (provider) {
      case "quickbooks":
        return;
      case "stripe":
        await withdrawStripe(returnId, invoiceId);
        return;
      default: {
        const exhaustive: never = provider;
        return exhaustive;
      }
    }
  } catch (error) {
    console.error(error);
  }
}

export async function recordOfflinePayment(returnId: string, invoiceId: string): Promise<void> {
  const provider = await activeInvoicingProvider();
  switch (provider) {
    case null:
    case "quickbooks":
      throw new Error("Record cash or check payments in QuickBooks, or mark the fee paid here.");
    case "stripe":
      await syncStripeDraft(returnId);
      await recordStripeOfflinePayment(returnId, invoiceId);
      return;
    default: {
      const exhaustive: never = provider;
      return exhaustive;
    }
  }
}

export async function refreshInvoice(returnId: string): Promise<void> {
  try {
    const provider = await activeInvoicingProvider();
    if (!provider) return;
    switch (provider) {
      case "quickbooks":
        await refreshQuickBooksInvoice(returnId);
        return;
      case "stripe":
        await refreshStripeInvoice(returnId);
        return;
      default: {
        const exhaustive: never = provider;
        return exhaustive;
      }
    }
  } catch (error) {
    console.error(error);
  }
}

export async function refreshSentInvoices(): Promise<void> {
  const provider = await activeInvoicingProvider();
  if (!provider) return;
  switch (provider) {
    case "quickbooks":
      await refreshQuickBooksSent();
      break;
    case "stripe":
      await refreshStripeSent();
      break;
    default: {
      const exhaustive: never = provider;
      return exhaustive;
    }
  }
  await refreshEngagementFees();
  await refreshBookkeepingSubscriptions();
}

export async function invoicePaymentUrls(returnIds: string[]): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  const provider = await activeInvoicingProvider();
  if (!provider) return urls;
  for (const returnId of returnIds) {
    const url = await paymentUrl(provider, returnId);
    if (url) urls.set(returnId, url);
  }
  return urls;
}

function paymentUrl(provider: InvoicingProvider, returnId: string): Promise<string | null> {
  switch (provider) {
    case "quickbooks":
      return quickBooksPaymentUrl(returnId);
    case "stripe":
      return stripePaymentUrl(returnId);
    default: {
      const exhaustive: never = provider;
      return exhaustive;
    }
  }
}

export async function billingDesk(profileId: string, returnId: string): Promise<BillingDesk | null> {
  const provider = await activeInvoicingProvider();
  if (!provider) return null;
  switch (provider) {
    case "quickbooks":
      return { provider, label: invoicingProviderLabel(provider), externalUrl: await quickBooksInvoiceUrl(returnId), cardLast4: null };
    case "stripe": {
      const [externalUrl, cardLast4] = await Promise.all([stripeInvoiceUrl(returnId), stripeCardOnFile(profileId)]);
      return { provider, label: invoicingProviderLabel(provider), externalUrl, cardLast4 };
    }
    default: {
      const exhaustive: never = provider;
      return exhaustive;
    }
  }
}

export async function retryAlerts(profileId: string, returnId: string, sendInvoice: boolean): Promise<void> {
  const alerts = await integrationAlerts(profileId, returnId);
  for (const alert of alerts) {
    if (alert.action === "invoice-send") {
      if (sendInvoice) await deliverInvoice(returnId, "email");
      continue;
    }
    if (alert.action === "file" || alert.action === "signature") {
      if (alert.action === "file") await syncDocument(alert.subjectId);
      else await syncSignature(alert.subjectId);
      continue;
    }
    if (alert.action === "invoice-draft") {
      await syncInvoiceDraft(returnId);
      continue;
    }
    if (alert.action === "invoice-payment") {
      await refreshInvoice(returnId);
      continue;
    }
    if (alert.action === "invoice-withdraw") {
      await withdrawInvoice(returnId, alert.subjectId);
      continue;
    }
    if (alert.provider === "monday" || alert.action === "return") await syncReturn(returnId);
    if (alert.action === "client" || alert.action === "customer") await syncClient(profileId);
  }
}

export async function draftEngagementInvoice(returnId: string): Promise<void> {
  try {
    const store = getStore();
    const item = await store.getReturn(returnId);
    if (!item) return;
    const profile = await store.getProfile(item.profileId);
    if (!profile) return;
    await sendEngagementFee(profile.id);
    const catalog = await store.getFilingCatalog();
    const subscribed = subscriptionLive(await getIntegrations().readSubscription(profile.id));
    const quoted = quoteLines(catalog.rates, {
      services: item.services,
      taxpayerType: item.taxpayerType,
      intake: item.desk.dataForm ?? clientIntake(profile),
      bookkeepingMonths: item.desk.serviceChoices.bookkeepingMonths,
      bookkeepingTier: item.desk.serviceChoices.bookkeepingTier,
      payrollForms: item.desk.serviceChoices.payrollForms,
    });
    const calculated = subscribed ? quoted.filter((line) => line.key !== "bookkeeping") : quoted;
    const invoices = await store.listInvoices(returnId);
    const locked = invoices.filter((row) => row.status !== "draft");
    const covered = new Set(locked.flatMap((row) => billedKeys(row.lines, item.services)));
    const fresh = calculated.filter((line) => !covered.has(line.key));
    const draft = invoices.find((row) => row.status === "draft");
    if (draft) {
      const kept = subscribed ? draft.lines.filter((line) => line.key !== "bookkeeping") : draft.lines;
      const lines = mergeQuoteLines(fresh, kept);
      await store.saveInvoice({
        id: draft.id,
        returnId,
        amountCents: quoteTotal(lines),
        status: "draft",
        instructions: draft.instructions,
        lines,
      });
    } else if (fresh.length > 0) {
      await store.saveInvoice({
        returnId,
        amountCents: quoteTotal(fresh),
        status: "draft",
        instructions: "Draft estimate from the price list. Approve it before the client is asked to pay.",
        lines: fresh,
        create: true,
      });
    } else {
      return;
    }
    await syncInvoiceDraft(returnId);
  } catch (error) {
    console.error(error);
  }
}
