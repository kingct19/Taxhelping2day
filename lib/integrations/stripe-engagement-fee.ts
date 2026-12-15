import { createHash } from "crypto";
import type Stripe from "stripe";
import { engagementFeeFromLink, engagementFeePurpose } from "@/lib/engagement-fee";
import type { StripeConfig } from "@/lib/integrations/config";
import { engagementRefundCents } from "@/lib/fee-schedule";
import { getIntegrations, type IntegrationLink } from "@/lib/integrations/repository";
import { stripeClient, stripeErrorMessage } from "@/lib/integrations/stripe-client";
import { stripeConfig } from "@/lib/integrations/stripe-connect";
import { connectedRequest, deliverStripeInvoice, ensureStripeCustomer, ensureStripeProduct, linkedTo } from "@/lib/integrations/stripe-invoicing";
import { attempt } from "@/lib/integrations/sync";
import { getStore } from "@/lib/store";

function key(...parts: string[]): string {
  return createHash("sha256").update(parts.join(":")).digest("hex").slice(0, 48);
}

export async function stripeFeeLink(profileId: string): Promise<IntegrationLink | null> {
  const config = await stripeConfig();
  if (!config) return null;
  const link = await getIntegrations().findLink("stripe", engagementFeePurpose, profileId);
  return linkedTo(link, config.accountId) ? link : null;
}

export async function sendStripeEngagementFee(profileId: string, amountCents: number): Promise<void> {
  const config = await stripeConfig();
  if (!config || (await stripeFeeLink(profileId))) return;
  const profile = await getStore().getProfile(profileId);
  if (!profile || profile.role !== "client" || !profile.email) return;
  await attempt({ provider: "stripe", action: "engagement-fee", profileId, returnId: null, subjectId: profileId }, async () => {
    const stripe = stripeClient();
    const customer = await ensureStripeCustomer(config.accountId, profile);
    const product = await ensureStripeProduct(config.accountId, "engagementFee");
    const invoice = await stripe.invoices.create(
      {
        customer,
        collection_method: "send_invoice",
        days_until_due: config.daysUntilDue,
        auto_advance: false,
        pending_invoice_items_behavior: "exclude",
        metadata: { profileId, purpose: engagementFeePurpose },
      },
      connectedRequest(config.accountId, key("fee-invoice", config.accountId, profileId)),
    );
    if (!invoice.id) throw new Error("Stripe did not create the engagement fee invoice.");
    await stripe.invoiceItems.create(
      {
        customer,
        invoice: invoice.id,
        description: "Engagement fee",
        quantity: 1,
        price_data: { currency: "usd", product, unit_amount: amountCents },
        metadata: { serviceKey: "engagementFee" },
      },
      connectedRequest(config.accountId, key("fee-item", config.accountId, invoice.id)),
    );
    const state = await deliverStripeInvoice(config.accountId, invoice.id, { kind: "email" });
    await getIntegrations().saveLink({
      provider: "stripe",
      purpose: engagementFeePurpose,
      profileId,
      returnId: null,
      subjectId: profileId,
      externalId: invoice.id,
      meta: { accountId: config.accountId, customerId: customer, status: "sent", amountCents, paidCents: 0, refundedCents: 0, paymentUrl: state.hostedUrl ?? "" },
    });
  });
}

async function creditPaidFee(config: StripeConfig, link: IntegrationLink, paidCents: number): Promise<void> {
  if (link.meta.status !== "sent") return;
  const customerId = typeof link.meta.customerId === "string" ? link.meta.customerId : "";
  if (!customerId) throw new Error("The engagement fee has no Stripe customer.");
  if (paidCents > 0) {
    await stripeClient().customers.createBalanceTransaction(
      customerId,
      { amount: -paidCents, currency: "usd", description: "Engagement fee credit toward the first service invoice", metadata: { profileId: link.subjectId } },
      connectedRequest(config.accountId, key("fee-credit", config.accountId, link.externalId)),
    );
  }
  await getIntegrations().saveLink({ ...link, meta: { ...link.meta, status: "paid", paidCents } });
}

export async function handleEngagementFeeInvoice(config: StripeConfig, type: string, invoice: Stripe.Invoice): Promise<boolean> {
  if (!invoice.id || invoice.metadata?.purpose !== engagementFeePurpose) return false;
  const link = (await getIntegrations().listLinks("stripe", engagementFeePurpose)).find((row) => row.externalId === invoice.id && linkedTo(row, config.accountId));
  if (!link) return true;
  if (type === "invoice.paid") await creditPaidFee(config, link, invoice.amount_paid);
  else if (type === "invoice.voided" && link.meta.status === "sent") await getIntegrations().saveLink({ ...link, meta: { ...link.meta, status: "void" } });
  return true;
}

export async function refreshStripeEngagementFees(): Promise<void> {
  const config = await stripeConfig();
  if (!config) return;
  const waiting = (await getIntegrations().listLinks("stripe", engagementFeePurpose)).filter((link) => linkedTo(link, config.accountId) && link.meta.status === "sent");
  for (const link of waiting) {
    try {
      const invoice = await stripeClient().invoices.retrieve(link.externalId, {}, connectedRequest(config.accountId));
      if (invoice.status === "paid") await creditPaidFee(config, link, invoice.amount_paid);
      else if (invoice.status === "void") await getIntegrations().saveLink({ ...link, meta: { ...link.meta, status: "void" } });
    } catch (error) {
      console.error(error);
    }
  }
}

export async function refundStripeEngagementFee(profileId: string): Promise<void> {
  const config = await stripeConfig();
  const link = await stripeFeeLink(profileId);
  if (!config || !link || link.meta.status !== "paid") return;
  const fee = engagementFeeFromLink(link);
  const customerId = typeof link.meta.customerId === "string" ? link.meta.customerId : "";
  await attempt({ provider: "stripe", action: "engagement-fee-refund", profileId, returnId: null, subjectId: profileId }, async () => {
    const stripe = stripeClient();
    const customer = await stripe.customers.retrieve(customerId, {}, connectedRequest(config.accountId));
    if (customer.deleted || customer.balance > -fee.paidCents) return;
    const refund = engagementRefundCents((await getStore().getFilingCatalog()).rates, fee.paidCents);
    if (refund > 0) {
      const payments = await stripe.invoicePayments.list({ invoice: link.externalId, limit: 10 }, connectedRequest(config.accountId));
      const intent = payments.data.find((row) => row.status === "paid" && row.payment.payment_intent)?.payment.payment_intent;
      const intentId = typeof intent === "string" ? intent : intent?.id;
      if (!intentId) throw new Error(`The engagement fee was paid outside Stripe. Refund ${(refund / 100).toFixed(2)} dollars by hand.`);
      try {
        await stripe.refunds.create(
          { payment_intent: intentId, amount: refund, metadata: { profileId, purpose: engagementFeePurpose } },
          connectedRequest(config.accountId, key("fee-refund", config.accountId, link.externalId)),
        );
      } catch (error) {
        throw new Error(stripeErrorMessage(error, "Stripe could not refund the engagement fee."));
      }
    }
    await stripe.customers.createBalanceTransaction(
      customerId,
      { amount: fee.paidCents, currency: "usd", description: "Engagement fee credit removed after cancellation", metadata: { profileId } },
      connectedRequest(config.accountId, key("fee-uncredit", config.accountId, link.externalId)),
    );
    await getIntegrations().saveLink({ ...link, meta: { ...link.meta, status: "refunded", refundedCents: refund } });
  });
}
