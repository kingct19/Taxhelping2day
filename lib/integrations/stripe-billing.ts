import Stripe from "stripe";
import type { StripeConfig } from "@/lib/integrations/config";
import { getIntegrations, type IntegrationLink } from "@/lib/integrations/repository";
import { customerPayUrl, portalStatusFromStripe, stripeLineItems, stripeLinesFingerprint } from "@/lib/integrations/rules";
import { stripeErrorMessage } from "@/lib/integrations/stripe-client";
import { removeStripeWebhook, requireStripeAccount, stripeConfig, stripeDashboardUrl } from "@/lib/integrations/stripe-connect";
import {
  createStripeDraft,
  deliverStripeInvoice,
  ensureStripeCustomer,
  linkedTo,
  payStripeOutOfBand,
  readStripeInvoice,
  replaceStripeLines,
  savedStripeCard,
  withdrawStripeInvoice,
  type StripeInvoiceState,
} from "@/lib/integrations/stripe-invoicing";
import { handleEngagementFeeInvoice } from "@/lib/integrations/stripe-engagement-fee";
import { applySubscriptionEvent } from "@/lib/integrations/stripe-subscriptions";
import { attempt } from "@/lib/integrations/sync";
import { getStore } from "@/lib/store";
import type { Invoice, Profile } from "@/lib/types";

export type StripeDeliveryMode = "email" | "card";

const hostedUrlFreshness = 7 * 24 * 60 * 60 * 1000;

async function returnContext(returnId: string) {
  const store = getStore();
  const item = await store.getReturn(returnId);
  const profile = item ? await store.getProfile(item.profileId) : null;
  const invoices = await store.listInvoices(returnId);
  return { item, profile, invoices };
}

async function invoiceLink(accountId: string, invoiceId: string): Promise<IntegrationLink | null> {
  const link = await getIntegrations().findLink("stripe", "invoice", invoiceId);
  return linkedTo(link, accountId) ? link : null;
}

async function readIfPresent(accountId: string, invoiceId: string): Promise<StripeInvoiceState | null> {
  try {
    return await readStripeInvoice(accountId, invoiceId);
  } catch (error) {
    if (error instanceof Stripe.errors.StripeInvalidRequestError && error.code === "resource_missing") return null;
    throw error;
  }
}

function generationOf(link: IntegrationLink | null): number {
  const value = link?.meta.generation;
  return typeof value === "number" && Number.isInteger(value) ? value : 0;
}

async function saveInvoiceLink(input: { config: StripeConfig; invoice: Invoice; profileId: string; state: StripeInvoiceState; fingerprint: string; generation: number }): Promise<void> {
  await getIntegrations().saveLink({
    provider: "stripe",
    purpose: "invoice",
    profileId: input.profileId,
    returnId: input.invoice.returnId,
    subjectId: input.invoice.id,
    externalId: input.state.id,
    meta: {
      accountId: input.config.accountId,
      fingerprint: input.fingerprint,
      generation: input.generation,
      status: input.state.status,
      hostedUrl: input.state.hostedUrl ?? "",
      hostedUrlAt: new Date().toISOString(),
    },
  });
}

async function writeStripeInvoice(config: StripeConfig, profile: Profile, invoice: Invoice, fallback: string): Promise<StripeInvoiceState | null> {
  const lines = stripeLineItems(invoice, fallback);
  if (lines.length === 0) return null;
  const fingerprint = stripeLinesFingerprint(lines);
  const customerId = await ensureStripeCustomer(config.accountId, profile);
  const link = await invoiceLink(config.accountId, invoice.id);
  const current = link ? await readIfPresent(config.accountId, link.externalId) : null;
  const generation = generationOf(link);
  if (current && link?.meta.fingerprint === fingerprint && current.status !== "void") return current;
  if (current?.status === "paid") {
    await applyStripeState(link, current);
    return current;
  }
  if (current?.status === "draft") {
    await replaceStripeLines(config.accountId, current.id, customerId, lines);
    const state = await readStripeInvoice(config.accountId, current.id);
    await saveInvoiceLink({ config, invoice, profileId: profile.id, state, fingerprint, generation });
    return state;
  }
  if (current && (current.status === "open" || current.status === "uncollectible")) await withdrawStripeInvoice(config.accountId, current.id);
  const nextGeneration = link ? generation + 1 : 0;
  const draftId = await createStripeDraft({
    accountId: config.accountId,
    customerId,
    daysUntilDue: config.daysUntilDue,
    returnId: invoice.returnId,
    portalInvoiceId: invoice.id,
    generation: nextGeneration,
  });
  await replaceStripeLines(config.accountId, draftId, customerId, lines);
  let state = await readStripeInvoice(config.accountId, draftId);
  if (invoice.status === "sent") state = await deliverStripeInvoice(config.accountId, draftId, { kind: "email" });
  await saveInvoiceLink({ config, invoice, profileId: profile.id, state, fingerprint, generation: nextGeneration });
  return state;
}

export async function syncStripeDraft(returnId: string): Promise<void> {
  const config = await stripeConfig();
  if (!config) return;
  const { item, profile, invoices } = await returnContext(returnId);
  const invoice = invoices.find((row) => row.status === "draft") ?? invoices.find((row) => row.status === "sent");
  if (!item || !profile || !invoice) return;
  await attempt({ provider: "stripe", action: "invoice-draft", profileId: item.profileId, returnId, subjectId: invoice.id }, async () => {
    await writeStripeInvoice(config, profile, invoice, `${item.taxYear} ${item.entity}`);
  });
}

export async function sendStripeDraft(input: { returnId: string; profileId: string; invoice: Invoice; mode: StripeDeliveryMode }): Promise<void> {
  const config = await requireStripeAccount();
  const { item, profile } = await returnContext(input.returnId);
  if (!item || !profile) throw new Error("Return not found.");
  const subject = { provider: "stripe" as const, action: "invoice-send", profileId: input.profileId, returnId: input.returnId, subjectId: input.invoice.id };
  try {
    const written = await writeStripeInvoice(config, profile, input.invoice, `${item.taxYear} ${item.entity}`);
    if (!written) throw new Error("Price at least one line before the invoice is sent.");
    let state = written;
    if (state.status === "draft" || state.status === "open") {
      if (input.mode === "card") {
        const customerId = await ensureStripeCustomer(config.accountId, profile);
        const card = await savedStripeCard(config.accountId, customerId);
        if (!card) throw new Error("This client has no card on file in Stripe. Email the invoice instead.");
        state = await deliverStripeInvoice(config.accountId, state.id, { kind: "card", paymentMethodId: card.id });
      } else {
        state = await deliverStripeInvoice(config.accountId, state.id, { kind: "email" });
      }
    }
    const status = portalStatusFromStripe(state.status, state.amountRemaining) === "paid" ? "paid" : "sent";
    await getStore().saveInvoice({ id: input.invoice.id, returnId: input.returnId, amountCents: input.invoice.amountCents, status, instructions: input.invoice.instructions, lines: input.invoice.lines });
    const link = await invoiceLink(config.accountId, input.invoice.id);
    if (link) await getIntegrations().saveLink({ ...link, meta: { ...link.meta, status: state.status, hostedUrl: state.hostedUrl ?? "", hostedUrlAt: new Date().toISOString() } });
    await getIntegrations().savePush({ ...subject, status: "sent", error: "" });
  } catch (error) {
    const message = stripeErrorMessage(error, "Stripe could not send the invoice.");
    await getIntegrations().savePush({ ...subject, status: "failed", error: message });
    throw new Error(message);
  }
}

export async function withdrawStripe(returnId: string, invoiceId: string): Promise<void> {
  const config = await stripeConfig();
  if (!config) return;
  const link = await invoiceLink(config.accountId, invoiceId);
  if (!link) return;
  await attempt({ provider: "stripe", action: "invoice-withdraw", profileId: link.profileId, returnId, subjectId: invoiceId }, async () => {
    const state = await withdrawStripeInvoice(config.accountId, link.externalId);
    await getIntegrations().saveLink({ ...link, meta: { ...link.meta, fingerprint: "", status: state?.status ?? "deleted", hostedUrl: "" } });
  });
}

export async function recordStripeOfflinePayment(returnId: string, invoiceId: string): Promise<void> {
  const config = await requireStripeAccount();
  const link = await invoiceLink(config.accountId, invoiceId);
  if (!link || link.returnId !== returnId) throw new Error("Stripe does not have this invoice yet.");
  try {
    const state = await payStripeOutOfBand(config.accountId, link.externalId);
    await applyStripeState(link, state);
  } catch (error) {
    throw new Error(stripeErrorMessage(error, "Stripe could not record the payment."));
  }
}

export async function applyStripeState(link: IntegrationLink | null, state: StripeInvoiceState): Promise<void> {
  if (!link?.returnId) return;
  const store = getStore();
  const invoice = (await store.listInvoices(link.returnId)).find((row) => row.id === link.subjectId);
  if (invoice && invoice.status !== "waived" && invoice.status !== "paid" && portalStatusFromStripe(state.status, state.amountRemaining) === "paid") {
    await store.saveInvoice({ id: invoice.id, returnId: link.returnId, amountCents: invoice.amountCents, status: "paid", instructions: invoice.instructions, lines: invoice.lines });
  }
  const hostedUrl = state.hostedUrl ?? "";
  if (link.meta.status === state.status && link.meta.hostedUrl === hostedUrl) return;
  await getIntegrations().saveLink({ ...link, meta: { ...link.meta, status: state.status, hostedUrl, hostedUrlAt: new Date().toISOString() } });
}

function settled(link: IntegrationLink): boolean {
  return link.meta.status === "paid" || link.meta.status === "void" || link.meta.status === "deleted";
}

export async function refreshStripeInvoice(returnId: string): Promise<void> {
  const config = await stripeConfig();
  if (!config) return;
  const links = (await getIntegrations().listLinks("stripe", "invoice")).filter((link) => link.returnId === returnId && linkedTo(link, config.accountId) && !settled(link));
  for (const link of links) {
    const state = await readIfPresent(config.accountId, link.externalId);
    if (state) await applyStripeState(link, state);
  }
}

export async function refreshStripeSent(): Promise<void> {
  const config = await stripeConfig();
  if (!config) return;
  const links = (await getIntegrations().listLinks("stripe", "invoice")).filter((link) => linkedTo(link, config.accountId) && link.meta.status === "open");
  for (const link of links) {
    try {
      const state = await readIfPresent(config.accountId, link.externalId);
      if (state) await applyStripeState(link, state);
    } catch (error) {
      console.error(error);
    }
  }
}

export async function stripePaymentUrl(returnId: string): Promise<string | null> {
  const config = await stripeConfig();
  if (!config) return null;
  const invoices = await getStore().listInvoices(returnId);
  const sent = invoices.filter((row) => row.status === "sent").map((row) => row.id);
  const links = (await getIntegrations().listLinks("stripe", "invoice")).filter((link) => linkedTo(link, config.accountId) && sent.includes(link.subjectId));
  const link = links[0];
  if (!link) return null;
  const cached = customerPayUrl(link.meta.hostedUrl);
  const cachedAt = typeof link.meta.hostedUrlAt === "string" ? Date.parse(link.meta.hostedUrlAt) : 0;
  if (cached && Date.now() - cachedAt < hostedUrlFreshness) return cached;
  try {
    const state = await readIfPresent(config.accountId, link.externalId);
    if (!state) return null;
    await applyStripeState(link, state);
    return customerPayUrl(state.hostedUrl);
  } catch (error) {
    console.error(error);
    return cached;
  }
}

export async function stripeInvoiceUrl(returnId: string): Promise<string | null> {
  const config = await stripeConfig();
  if (!config) return null;
  const invoices = await getStore().listInvoices(returnId);
  const current = invoices.find((row) => row.status === "draft") ?? invoices.find((row) => row.status === "sent") ?? invoices[0];
  if (!current) return null;
  const link = await invoiceLink(config.accountId, current.id);
  return link ? stripeDashboardUrl(config, `/invoices/${link.externalId}`) : null;
}

export async function stripeCardOnFile(profileId: string): Promise<string | null> {
  const config = await stripeConfig();
  if (!config) return null;
  const link = await getIntegrations().findLink("stripe", "customer", profileId);
  if (!linkedTo(link, config.accountId)) return null;
  try {
    return (await savedStripeCard(config.accountId, link.externalId))?.last4 ?? null;
  } catch (error) {
    console.error(error);
    return null;
  }
}

export type StripeEventOutcome = "processed" | "duplicate" | "ignored";

const invoiceFailures: Record<string, string> = {
  "invoice.payment_failed": "The client's payment failed in Stripe.",
  "invoice.payment_action_required": "The client has to confirm the payment with their bank in Stripe.",
  "invoice.overdue": "The Stripe invoice is past due.",
  "invoice.voided": "The Stripe invoice was voided in Stripe.",
  "invoice.marked_uncollectible": "The Stripe invoice was marked uncollectible in Stripe.",
};

export async function handleStripeEvent(event: Stripe.Event): Promise<StripeEventOutcome> {
  const repo = getIntegrations();
  const config = await stripeConfig();
  if (!config || event.account !== config.accountId) return "ignored";
  if (!(await repo.claimEvent({ id: event.id, type: event.type, account: event.account ?? "" }))) return "duplicate";
  try {
    if (event.type === "account.application.deauthorized") {
      await removeStripeWebhook(config.webhookEndpointId);
      await repo.deleteConnection("stripe");
    } else if (event.type.startsWith("invoice.")) {
      const invoice = event.data.object as Stripe.Invoice;
      if (!(await handleEngagementFeeInvoice(config, event.type, invoice))) await handleInvoiceEvent(config, event.type, invoice);
    } else if (event.type.startsWith("customer.subscription.")) {
      await applySubscriptionEvent(event.data.object as Stripe.Subscription);
    }
  } catch (error) {
    await repo.releaseEvent(event.id);
    throw error;
  }
  return "processed";
}

async function handleInvoiceEvent(config: StripeConfig, type: string, object: Stripe.Invoice): Promise<void> {
  const repo = getIntegrations();
  const link = (await repo.listLinks("stripe", "invoice")).find((row) => row.externalId === object.id && linkedTo(row, config.accountId)) ?? null;
  if (!link || !object.id) return;
  const state = await readIfPresent(config.accountId, object.id);
  if (!state) return;
  await applyStripeState(link, state);
  const push = { provider: "stripe" as const, action: "invoice-payment", profileId: link.profileId, returnId: link.returnId, subjectId: link.subjectId };
  if (type === "invoice.paid") {
    await repo.savePush({ ...push, status: "sent", error: "" });
    return;
  }
  const failure = invoiceFailures[type];
  if (failure) await repo.savePush({ ...push, status: "failed", error: failure });
}
