import { createHash } from "crypto";
import type Stripe from "stripe";
import type { BookkeepingTier } from "@/lib/fee-schedule";
import { getIntegrations } from "@/lib/integrations/repository";
import { stripeErrorMessage, stripeClient } from "@/lib/integrations/stripe-client";
import { requireStripeAccount } from "@/lib/integrations/stripe-connect";
import { connectedRequest, ensureStripeCustomer, ensureStripeProduct, savedStripeCard } from "@/lib/integrations/stripe-invoicing";
import { getStore } from "@/lib/store";
import { subscriptionStatusFromStripe, type ClientSubscription } from "@/lib/subscriptions";

function productKey(tier: BookkeepingTier): string {
  switch (tier) {
    case "basic":
      return "bookkeepingBasic";
    case "mid":
      return "bookkeepingMid";
    case "full":
      return "bookkeepingFull";
    default: {
      const exhaustive: never = tier;
      return exhaustive;
    }
  }
}

async function monthlyItem(accountId: string, tier: BookkeepingTier, amountCents: number) {
  const product = await ensureStripeProduct(accountId, productKey(tier));
  return { price_data: { currency: "usd", product, unit_amount: amountCents, recurring: { interval: "month" as const } } };
}

function startKey(accountId: string, profileId: string, startedAt: string): string {
  return createHash("sha256").update(["subscription", accountId, profileId, startedAt].join(":")).digest("hex").slice(0, 48);
}

function subscriptionItemId(subscription: Stripe.Subscription): string {
  const item = subscription.items.data[0];
  if (!item) throw new Error("The Stripe subscription has no bookkeeping item.");
  return item.id;
}

export async function startStripeSubscription(profileId: string, tier: BookkeepingTier, amountCents: number): Promise<ClientSubscription> {
  const config = await requireStripeAccount();
  const repo = getIntegrations();
  const profile = await getStore().getProfile(profileId);
  if (!profile) throw new Error("Client not found.");
  const startedAt = new Date().toISOString();
  try {
    const customer = await ensureStripeCustomer(config.accountId, profile);
    const card = await savedStripeCard(config.accountId, customer);
    const billing: Pick<Stripe.SubscriptionCreateParams, "collection_method" | "days_until_due" | "default_payment_method"> = card
      ? { collection_method: "charge_automatically", default_payment_method: card.id }
      : { collection_method: "send_invoice", days_until_due: config.daysUntilDue };
    const created = await stripeClient().subscriptions.create(
      {
        customer,
        items: [await monthlyItem(config.accountId, tier, amountCents)],
        ...billing,
        metadata: { profileId, tier },
      },
      connectedRequest(config.accountId, startKey(config.accountId, profileId, startedAt)),
    );
    const row: ClientSubscription = {
      profileId,
      provider: "stripe",
      externalId: created.id,
      tier,
      amountCents,
      status: subscriptionStatusFromStripe(created.status),
      startedAt,
      canceledAt: null,
      updatedAt: startedAt,
    };
    await repo.saveSubscription(row);
    return row;
  } catch (error) {
    throw new Error(stripeErrorMessage(error, "Stripe could not start the subscription."));
  }
}

export async function changeStripeSubscription(current: ClientSubscription, tier: BookkeepingTier, amountCents: number): Promise<ClientSubscription> {
  const config = await requireStripeAccount();
  const repo = getIntegrations();
  const profileId = current.profileId;
  try {
    const stripe = stripeClient();
    const subscription = await stripe.subscriptions.retrieve(current.externalId, {}, connectedRequest(config.accountId));
    const updated = await stripe.subscriptions.update(
      current.externalId,
      {
        items: [{ id: subscriptionItemId(subscription), ...(await monthlyItem(config.accountId, tier, amountCents)) }],
        proration_behavior: "none",
        metadata: { profileId, tier },
      },
      connectedRequest(config.accountId),
    );
    const row: ClientSubscription = { ...current, tier, amountCents, status: subscriptionStatusFromStripe(updated.status), updatedAt: new Date().toISOString() };
    await repo.saveSubscription(row);
    return row;
  } catch (error) {
    throw new Error(stripeErrorMessage(error, "Stripe could not change the subscription."));
  }
}

export async function cancelStripeSubscription(current: ClientSubscription): Promise<ClientSubscription> {
  const config = await requireStripeAccount();
  const repo = getIntegrations();
  try {
    await stripeClient().subscriptions.cancel(current.externalId, {}, connectedRequest(config.accountId));
  } catch (error) {
    throw new Error(stripeErrorMessage(error, "Stripe could not cancel the subscription."));
  }
  const now = new Date().toISOString();
  const row: ClientSubscription = { ...current, status: "canceled", canceledAt: now, updatedAt: now };
  await repo.saveSubscription(row);
  return row;
}

export async function applySubscriptionEvent(subscription: Stripe.Subscription): Promise<void> {
  const repo = getIntegrations();
  const current = await repo.findSubscription("stripe", subscription.id);
  if (!current) return;
  const status = subscriptionStatusFromStripe(subscription.status);
  const amount = subscription.items.data[0]?.price.unit_amount;
  const canceledAt = status === "canceled" ? current.canceledAt ?? new Date((subscription.ended_at ?? subscription.canceled_at ?? Date.now() / 1000) * 1000).toISOString() : null;
  const next: ClientSubscription = {
    ...current,
    status,
    amountCents: typeof amount === "number" && amount > 0 ? amount : current.amountCents,
    canceledAt,
  };
  if (next.status === current.status && next.amountCents === current.amountCents && next.canceledAt === current.canceledAt) return;
  await repo.saveSubscription({ ...next, updatedAt: new Date().toISOString() });
}
