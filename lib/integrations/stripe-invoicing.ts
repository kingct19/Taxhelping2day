import { createHash } from "crypto";
import type Stripe from "stripe";
import { getIntegrations, type IntegrationLink } from "@/lib/integrations/repository";
import { isStripeInvoiceStatus, stripeProductFor, type StripeInvoiceStatus, type StripeLineDraft } from "@/lib/integrations/rules";
import { stripeClient } from "@/lib/integrations/stripe-client";

export type StripeInvoiceState = {
  id: string;
  status: StripeInvoiceStatus;
  amountRemaining: number;
  hostedUrl: string | null;
};

export type StripeDelivery = { kind: "email" } | { kind: "card"; paymentMethodId: string };

export function connectedRequest(accountId: string, idempotencyKey?: string): Stripe.RequestOptions {
  return idempotencyKey ? { stripeContext: accountId, idempotencyKey } : { stripeContext: accountId };
}

function idempotency(...parts: string[]): string {
  return createHash("sha256").update(parts.join(":")).digest("hex").slice(0, 48);
}

export function linkedTo(link: IntegrationLink | null, accountId: string): link is IntegrationLink {
  return Boolean(link && link.meta.accountId === accountId);
}

export function stripeInvoiceState(invoice: Stripe.Invoice): StripeInvoiceState {
  return {
    id: invoice.id ?? "",
    status: isStripeInvoiceStatus(invoice.status) ? invoice.status : "draft",
    amountRemaining: invoice.amount_remaining,
    hostedUrl: invoice.hosted_invoice_url ?? null,
  };
}

export async function ensureStripeCustomer(accountId: string, profile: { id: string; email: string; name: string }): Promise<string> {
  const repo = getIntegrations();
  const link = await repo.findLink("stripe", "customer", profile.id);
  if (linkedTo(link, accountId)) return link.externalId;
  const stripe = stripeClient();
  const found = await findCustomer(accountId, profile);
  const customerId = found ?? (await stripe.customers.create(
    { email: profile.email || undefined, name: profile.name || profile.email, metadata: { profileId: profile.id } },
    connectedRequest(accountId, idempotency("customer", accountId, profile.id)),
  )).id;
  await repo.saveLink({ provider: "stripe", purpose: "customer", profileId: profile.id, returnId: null, subjectId: profile.id, externalId: customerId, meta: { accountId } });
  return customerId;
}

async function findCustomer(accountId: string, profile: { id: string; email: string }): Promise<string | null> {
  const stripe = stripeClient();
  try {
    const result = await stripe.customers.search({ query: `metadata['profileId']:'${profile.id.replace(/'/g, "")}'`, limit: 1 }, connectedRequest(accountId));
    const match = result.data[0];
    if (match) return match.id;
  } catch (error) {
    console.error(error);
  }
  if (!profile.email) return null;
  const listed = await stripe.customers.list({ email: profile.email, limit: 1 }, connectedRequest(accountId));
  return listed.data[0]?.id ?? null;
}

export async function ensureStripeProduct(accountId: string, lineKey: string): Promise<string> {
  const product = stripeProductFor(lineKey);
  const repo = getIntegrations();
  const link = await repo.findLink("stripe", "product", product.key);
  if (linkedTo(link, accountId)) return link.externalId;
  const created = await stripeClient().products.create(
    { name: product.name, metadata: { serviceKey: product.key } },
    connectedRequest(accountId, idempotency("product", accountId, product.key)),
  );
  await repo.saveLink({ provider: "stripe", purpose: "product", profileId: null, returnId: null, subjectId: product.key, externalId: created.id, meta: { accountId } });
  return created.id;
}

export async function readStripeInvoice(accountId: string, invoiceId: string): Promise<StripeInvoiceState> {
  return stripeInvoiceState(await stripeClient().invoices.retrieve(invoiceId, {}, connectedRequest(accountId)));
}

export async function createStripeDraft(input: {
  accountId: string;
  customerId: string;
  daysUntilDue: number;
  returnId: string;
  portalInvoiceId: string;
  generation: number;
}): Promise<string> {
  const invoice = await stripeClient().invoices.create(
    {
      customer: input.customerId,
      collection_method: "send_invoice",
      days_until_due: input.daysUntilDue,
      auto_advance: false,
      pending_invoice_items_behavior: "exclude",
      metadata: { returnId: input.returnId, portalInvoiceId: input.portalInvoiceId },
    },
    connectedRequest(input.accountId, idempotency("invoice", input.accountId, input.portalInvoiceId, String(input.generation), String(input.daysUntilDue))),
  );
  if (!invoice.id) throw new Error("Stripe did not create the invoice.");
  return invoice.id;
}

export async function replaceStripeLines(accountId: string, invoiceId: string, customerId: string, lines: StripeLineDraft[]): Promise<void> {
  const stripe = stripeClient();
  const existing = await stripe.invoiceItems.list({ invoice: invoiceId, limit: 100 }, connectedRequest(accountId));
  for (const item of existing.data) {
    await stripe.invoiceItems.del(item.id, {}, connectedRequest(accountId));
  }
  for (const line of lines) {
    const product = await ensureStripeProduct(accountId, line.key);
    await stripe.invoiceItems.create(
      {
        customer: customerId,
        invoice: invoiceId,
        description: line.description,
        quantity: line.quantity,
        price_data: { currency: "usd", product, unit_amount: line.unitCents },
        metadata: { serviceKey: line.key },
      },
      connectedRequest(accountId),
    );
  }
}

export async function deliverStripeInvoice(accountId: string, invoiceId: string, delivery: StripeDelivery): Promise<StripeInvoiceState> {
  const stripe = stripeClient();
  let state = await readStripeInvoice(accountId, invoiceId);
  if (state.status === "draft") {
    state = stripeInvoiceState(await stripe.invoices.finalizeInvoice(invoiceId, { auto_advance: false }, connectedRequest(accountId)));
  }
  if (state.status !== "open") return state;
  switch (delivery.kind) {
    case "email":
      return stripeInvoiceState(await stripe.invoices.sendInvoice(invoiceId, {}, connectedRequest(accountId)));
    case "card":
      return stripeInvoiceState(await stripe.invoices.pay(invoiceId, { payment_method: delivery.paymentMethodId, off_session: true }, connectedRequest(accountId)));
    default: {
      const exhaustive: never = delivery;
      return exhaustive;
    }
  }
}

export async function withdrawStripeInvoice(accountId: string, invoiceId: string): Promise<StripeInvoiceState | null> {
  const stripe = stripeClient();
  const state = await readStripeInvoice(accountId, invoiceId);
  switch (state.status) {
    case "draft":
      await stripe.invoices.del(invoiceId, {}, connectedRequest(accountId));
      return null;
    case "open":
    case "uncollectible":
      return stripeInvoiceState(await stripe.invoices.voidInvoice(invoiceId, {}, connectedRequest(accountId)));
    case "paid":
    case "void":
      return state;
    default: {
      const exhaustive: never = state.status;
      return exhaustive;
    }
  }
}

export async function payStripeOutOfBand(accountId: string, invoiceId: string): Promise<StripeInvoiceState> {
  const stripe = stripeClient();
  let state = await readStripeInvoice(accountId, invoiceId);
  if (state.status === "draft") {
    state = stripeInvoiceState(await stripe.invoices.finalizeInvoice(invoiceId, { auto_advance: false }, connectedRequest(accountId)));
  }
  if (state.status !== "open" && state.status !== "uncollectible") return state;
  return stripeInvoiceState(await stripe.invoices.pay(invoiceId, { paid_out_of_band: true }, connectedRequest(accountId)));
}

export async function savedStripeCard(accountId: string, customerId: string): Promise<{ id: string; last4: string } | null> {
  const stripe = stripeClient();
  const customer = await stripe.customers.retrieve(customerId, { expand: ["invoice_settings.default_payment_method"] }, connectedRequest(accountId));
  if (customer.deleted) return null;
  const preferred = customer.invoice_settings?.default_payment_method;
  if (preferred && typeof preferred !== "string" && preferred.card) return { id: preferred.id, last4: preferred.card.last4 };
  const cards = await stripe.paymentMethods.list({ customer: customerId, type: "card", limit: 1 }, connectedRequest(accountId));
  const card = cards.data[0];
  return card?.card ? { id: card.id, last4: card.card.last4 } : null;
}

export async function makeDefaultStripeCard(accountId: string, customerId: string, paymentMethodId: string): Promise<void> {
  await stripeClient().customers.update(customerId, { invoice_settings: { default_payment_method: paymentMethodId } }, connectedRequest(accountId));
}

export function stripeInvoiceDashboardPath(invoiceId: string): string {
  return `/invoices/${invoiceId}`;
}
