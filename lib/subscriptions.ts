import { bookkeepingTierCents, bookkeepingTierLabel, type BookkeepingTier, type FeeSchedule } from "@/lib/fee-schedule";
import type { InvoicingProvider } from "@/lib/integrations/invoicing-provider";

export const subscriptionStatuses = ["pending", "active", "past_due", "canceled"] as const;
export type SubscriptionStatus = (typeof subscriptionStatuses)[number];

export type ClientSubscription = {
  profileId: string;
  provider: InvoicingProvider;
  externalId: string;
  tier: BookkeepingTier;
  amountCents: number;
  status: SubscriptionStatus;
  startedAt: string;
  canceledAt: string | null;
  updatedAt: string;
};

export const maxSubscriptionCents = 10_000_000;

export function isSubscriptionStatus(value: string): value is SubscriptionStatus {
  return subscriptionStatuses.some((status) => status === value);
}

export function subscriptionAmount(rates: Pick<FeeSchedule, "bookkeepingBasic" | "bookkeepingMid">, tier: BookkeepingTier, customCents: number | null): number | null {
  const amount = tier === "full" ? customCents : bookkeepingTierCents(rates, tier);
  if (amount === null || !Number.isInteger(amount) || amount <= 0 || amount > maxSubscriptionCents) return null;
  return amount;
}

export function subscriptionStatusFromStripe(status: string): SubscriptionStatus {
  switch (status) {
    case "active":
    case "trialing":
      return "active";
    case "past_due":
    case "unpaid":
      return "past_due";
    case "canceled":
    case "incomplete_expired":
      return "canceled";
    default:
      return "pending";
  }
}

export function subscriptionLive(subscription: Pick<ClientSubscription, "status"> | null): boolean {
  return subscription !== null && subscription.status !== "canceled";
}

export function subscriptionStatusLabel(status: SubscriptionStatus): string {
  switch (status) {
    case "pending":
      return "Starting";
    case "active":
      return "Active";
    case "past_due":
      return "Payment past due";
    case "canceled":
      return "Canceled";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function subscriptionSummary(subscription: Pick<ClientSubscription, "tier" | "amountCents">): string {
  const amount = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(subscription.amountCents / 100);
  return `${bookkeepingTierLabel(subscription.tier)} bookkeeping, ${amount} a month`;
}
