import type Stripe from "stripe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultFeeSchedule } from "@/lib/fee-schedule";
import { createMemoryRepository, type IntegrationsRepository } from "@/lib/integrations/repository";
import { applySubscriptionEvent } from "@/lib/integrations/stripe-subscriptions";
import { subscriptionAmount, subscriptionLive, subscriptionStatusFromStripe, type ClientSubscription } from "@/lib/subscriptions";

const holder = vi.hoisted(() => ({ repo: null as IntegrationsRepository | null }));

vi.mock("@/lib/integrations/repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/integrations/repository")>();
  return { ...actual, getIntegrations: () => holder.repo };
});

const row: ClientSubscription = {
  profileId: "client-1",
  provider: "stripe",
  externalId: "sub_1",
  tier: "basic",
  amountCents: 15000,
  status: "pending",
  startedAt: "2026-12-01T00:00:00.000Z",
  canceledAt: null,
  updatedAt: "2026-12-01T00:00:00.000Z",
};

function stripeSubscription(status: string, amount: number): Stripe.Subscription {
  return { id: "sub_1", status, ended_at: 1_800_000_000, canceled_at: null, items: { data: [{ price: { unit_amount: amount } }] } } as unknown as Stripe.Subscription;
}

describe("subscriptionAmount", () => {
  const rates = defaultFeeSchedule();

  it("uses the tier price, or the custom amount for full service", () => {
    expect(subscriptionAmount(rates, "basic", null)).toBe(15000);
    expect(subscriptionAmount(rates, "mid", 99999)).toBe(30000);
    expect(subscriptionAmount(rates, "full", 45000)).toBe(45000);
    expect(subscriptionAmount(rates, "full", null)).toBeNull();
    expect(subscriptionAmount(rates, "full", 0)).toBeNull();
  });
});

describe("subscription status", () => {
  it("maps Stripe statuses", () => {
    expect(subscriptionStatusFromStripe("trialing")).toBe("active");
    expect(subscriptionStatusFromStripe("unpaid")).toBe("past_due");
    expect(subscriptionStatusFromStripe("incomplete_expired")).toBe("canceled");
    expect(subscriptionStatusFromStripe("incomplete")).toBe("pending");
    expect(subscriptionLive({ status: "past_due" })).toBe(true);
    expect(subscriptionLive({ status: "canceled" })).toBe(false);
    expect(subscriptionLive(null)).toBe(false);
  });
});

describe("subscription records", () => {
  beforeEach(() => {
    holder.repo = createMemoryRepository();
  });

  it("stores one subscription per client", async () => {
    const repo = holder.repo!;
    await repo.saveSubscription(row);
    await repo.saveSubscription({ ...row, externalId: "sub_2", tier: "mid", amountCents: 30000 });
    expect(await repo.readSubscription("client-1")).toMatchObject({ externalId: "sub_2", tier: "mid" });
    expect(await repo.findSubscription("stripe", "sub_1")).toBeNull();
    expect(await repo.findSubscription("stripe", "sub_2")).toMatchObject({ tier: "mid" });
    expect(await repo.findSubscription("quickbooks", "sub_2")).toBeNull();
  });

  it("follows Stripe webhook updates", async () => {
    const repo = holder.repo!;
    await repo.saveSubscription(row);
    await applySubscriptionEvent(stripeSubscription("active", 15000));
    expect(await repo.readSubscription("client-1")).toMatchObject({ status: "active", canceledAt: null });
    await applySubscriptionEvent(stripeSubscription("canceled", 15000));
    expect(await repo.readSubscription("client-1")).toMatchObject({ status: "canceled", canceledAt: new Date(1_800_000_000_000).toISOString() });
  });

  it("ignores subscriptions the portal did not start", async () => {
    await applySubscriptionEvent({ ...stripeSubscription("active", 100), id: "sub_other" } as Stripe.Subscription);
    expect(await holder.repo!.readSubscription("client-1")).toBeNull();
  });
});
