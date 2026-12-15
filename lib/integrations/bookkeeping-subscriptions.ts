import type { BookkeepingTier } from "@/lib/fee-schedule";
import { activeInvoicingProvider, type InvoicingProvider } from "@/lib/integrations/invoicing-provider";
import {
  cancelQuickBooksSubscription,
  changeQuickBooksSubscription,
  refreshQuickBooksSubscription,
  startQuickBooksSubscription,
} from "@/lib/integrations/quickbooks-subscriptions";
import { getIntegrations } from "@/lib/integrations/repository";
import { cancelStripeSubscription, changeStripeSubscription, startStripeSubscription } from "@/lib/integrations/stripe-subscriptions";
import { subscriptionLive, type ClientSubscription } from "@/lib/subscriptions";

async function liveSubscription(profileId: string, verb: string): Promise<ClientSubscription> {
  const current = await getIntegrations().readSubscription(profileId);
  if (!current || !subscriptionLive(current)) throw new Error(`This client has no bookkeeping subscription to ${verb}.`);
  return current;
}

export async function startBookkeepingSubscription(profileId: string, tier: BookkeepingTier, amountCents: number): Promise<ClientSubscription> {
  if (subscriptionLive(await getIntegrations().readSubscription(profileId))) throw new Error("This client already has a bookkeeping subscription. Change it instead.");
  const provider = await activeInvoicingProvider();
  switch (provider) {
    case null:
      throw new Error("Connect QuickBooks or Stripe in Settings first.");
    case "quickbooks":
      return startQuickBooksSubscription(profileId, tier, amountCents);
    case "stripe":
      return startStripeSubscription(profileId, tier, amountCents);
    default: {
      const exhaustive: never = provider;
      return exhaustive;
    }
  }
}

export async function changeBookkeepingSubscription(profileId: string, tier: BookkeepingTier, amountCents: number): Promise<ClientSubscription> {
  const current = await liveSubscription(profileId, "change");
  switch (current.provider) {
    case "quickbooks":
      return changeQuickBooksSubscription(current, tier, amountCents);
    case "stripe":
      return changeStripeSubscription(current, tier, amountCents);
    default: {
      const exhaustive: never = current.provider;
      return exhaustive;
    }
  }
}

export async function cancelBookkeepingSubscription(profileId: string): Promise<ClientSubscription> {
  const current = await liveSubscription(profileId, "cancel");
  switch (current.provider) {
    case "quickbooks":
      return cancelQuickBooksSubscription(current);
    case "stripe":
      return cancelStripeSubscription(current);
    default: {
      const exhaustive: never = current.provider;
      return exhaustive;
    }
  }
}

export async function readBookkeepingSubscription(profileId: string): Promise<{ provider: InvoicingProvider | null; subscription: ClientSubscription | null }> {
  const provider = await activeInvoicingProvider();
  if (!provider) return { provider: null, subscription: null };
  return { provider, subscription: await getIntegrations().readSubscription(profileId) };
}

export async function refreshBookkeepingSubscriptions(): Promise<void> {
  const rows = (await getIntegrations().listSubscriptions()).filter((row) => row.provider === "quickbooks" && subscriptionLive(row));
  for (const row of rows) {
    try {
      await refreshQuickBooksSubscription(row);
    } catch (error) {
      console.error(error);
    }
  }
}
