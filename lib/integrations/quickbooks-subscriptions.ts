import { bookkeepingTierLabel, type BookkeepingTier } from "@/lib/fee-schedule";
import { createRecurringInvoice, deleteRecurringInvoice, quickBooksConfig, readRecurringInvoice } from "@/lib/integrations/quickbooks";
import { forCompany } from "@/lib/integrations/quickbooks-links";
import { getIntegrations } from "@/lib/integrations/repository";
import { dollarsFromCents } from "@/lib/integrations/rules";
import { syncClient } from "@/lib/integrations/sync";
import { getStore } from "@/lib/store";
import type { ClientSubscription } from "@/lib/subscriptions";

const latestBillingDay = 28;

export function billingDay(startedAt: string): number {
  return Math.min(new Date(startedAt).getUTCDate(), latestBillingDay);
}

export function nextBillingDate(day: number, today: Date): string {
  const thisMonth = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), day);
  const next = today.getUTCDate() < day ? thisMonth : Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, day);
  return new Date(next).toISOString().slice(0, 10);
}

async function schedule(profileId: string, tier: BookkeepingTier, amountCents: number, startDate: string, day: number): Promise<string> {
  const config = await quickBooksConfig();
  if (!config?.realmId) throw new Error("QuickBooks is not connected.");
  if (!config.itemId) throw new Error("Choose the QuickBooks service item in Settings.");
  const profile = await getStore().getProfile(profileId);
  if (!profile?.email) throw new Error("Client not found.");
  await syncClient(profileId);
  const customer = forCompany(await getIntegrations().findLink("quickbooks", "customer", profileId), config.realmId);
  if (!customer) throw new Error("QuickBooks has no customer for this client yet.");
  return createRecurringInvoice({
    realmId: config.realmId,
    customerId: customer.externalId,
    itemId: config.itemId,
    email: profile.email,
    name: `Bookkeeping ${profile.name || profile.email} ${startDate}`,
    amount: dollarsFromCents(amountCents),
    description: `${bookkeepingTierLabel(tier)} bookkeeping, monthly`,
    startDate,
    dayOfMonth: day,
  });
}

async function realm(): Promise<string> {
  const config = await quickBooksConfig();
  if (!config?.realmId) throw new Error("QuickBooks is not connected.");
  return config.realmId;
}

export async function startQuickBooksSubscription(profileId: string, tier: BookkeepingTier, amountCents: number): Promise<ClientSubscription> {
  const startedAt = new Date().toISOString();
  const externalId = await schedule(profileId, tier, amountCents, startedAt.slice(0, 10), billingDay(startedAt));
  const row: ClientSubscription = { profileId, provider: "quickbooks", externalId, tier, amountCents, status: "active", startedAt, canceledAt: null, updatedAt: startedAt };
  await getIntegrations().saveSubscription(row);
  return row;
}

export async function changeQuickBooksSubscription(current: ClientSubscription, tier: BookkeepingTier, amountCents: number): Promise<ClientSubscription> {
  const day = billingDay(current.startedAt);
  const externalId = await schedule(current.profileId, tier, amountCents, nextBillingDate(day, new Date()), day);
  const row: ClientSubscription = { ...current, externalId, tier, amountCents, status: "active", updatedAt: new Date().toISOString() };
  await getIntegrations().saveSubscription(row);
  await deleteRecurringInvoice(await realm(), current.externalId);
  return row;
}

export async function cancelQuickBooksSubscription(current: ClientSubscription): Promise<ClientSubscription> {
  await deleteRecurringInvoice(await realm(), current.externalId);
  const now = new Date().toISOString();
  const row: ClientSubscription = { ...current, status: "canceled", canceledAt: now, updatedAt: now };
  await getIntegrations().saveSubscription(row);
  return row;
}

export async function refreshQuickBooksSubscription(current: ClientSubscription): Promise<void> {
  const config = await quickBooksConfig();
  if (!config?.realmId || current.status === "canceled") return;
  const recurring = await readRecurringInvoice(config.realmId, current.externalId);
  if (recurring?.active) return;
  const now = new Date().toISOString();
  await getIntegrations().saveSubscription({ ...current, status: "canceled", canceledAt: now, updatedAt: now });
}
