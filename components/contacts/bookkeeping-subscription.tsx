"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { manageSubscription } from "@/lib/actions";
import { bookkeepingTierLabel, bookkeepingTiers, isBookkeepingTier, type BookkeepingTier } from "@/lib/fee-schedule";
import type { InvoicingProvider } from "@/lib/integrations/invoicing-provider";
import { subscriptionLive, subscriptionStatusLabel, subscriptionSummary, type ClientSubscription } from "@/lib/subscriptions";
import type { FormResult } from "@/lib/types";

function money(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

function billing(provider: InvoicingProvider): { label: string; note: string } {
  switch (provider) {
    case "quickbooks":
      return { label: "QuickBooks", note: "QuickBooks emails a recurring invoice each month. A change starts on the next billing date." };
    case "stripe":
      return { label: "Stripe", note: "Stripe charges the card on file each month, or emails an invoice if there is no card." };
    default: {
      const exhaustive: never = provider;
      return exhaustive;
    }
  }
}

export function BookkeepingSubscription({
  profileId,
  provider,
  subscription,
  prices,
}: {
  profileId: string;
  provider: InvoicingProvider;
  subscription: ClientSubscription | null;
  prices: { basic: number; mid: number };
}) {
  const live = subscriptionLive(subscription);
  const [tier, setTier] = useState<BookkeepingTier>(live && subscription ? subscription.tier : "basic");
  const [state, action, pending] = useActionState(
    async (_state: FormResult, data: FormData) => manageSubscription(profileId, _state, data),
    { error: null },
  );
  const priceFor = (item: BookkeepingTier) => (item === "basic" ? ` · ${money(prices.basic)} a month` : item === "mid" ? ` · ${money(prices.mid)} a month` : " · Custom");

  return (
    <section className="grid gap-3 rounded-xl border bg-card p-4 text-sm">
      <div>
        <h2 className="font-medium">Bookkeeping subscription</h2>
        <p className="text-muted-foreground">
          {live && subscription
            ? `${subscriptionSummary(subscription)}. ${subscriptionStatusLabel(subscription.status)}.`
            : `Bill this client each month through ${billing(provider).label}.`}
        </p>
        <p className="text-muted-foreground">{billing(provider).note}</p>
      </div>
      {state.error ? <p role="alert" className="text-destructive">{state.error}</p> : null}
      <form action={action} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="change" value={live ? "change" : "start"} />
        <label className="grid gap-1">
          Level
          <select name="tier" value={tier} onChange={(event) => { if (isBookkeepingTier(event.target.value)) setTier(event.target.value); }} className="h-9 rounded-lg border border-input bg-white px-2">
            {bookkeepingTiers.map((item) => <option key={item} value={item}>{bookkeepingTierLabel(item)}{priceFor(item)}</option>)}
          </select>
        </label>
        {tier === "full" ? (
          <label className="grid gap-1">
            Each month
            <Input name="amount" inputMode="decimal" required placeholder="450.00" defaultValue={live && subscription?.tier === "full" ? (subscription.amountCents / 100).toFixed(2) : ""} className="w-32" />
          </label>
        ) : null}
        <Button type="submit" size="sm" disabled={pending}>{live ? "Change subscription" : "Start subscription"}</Button>
      </form>
      {live ? (
        <form action={action}>
          <input type="hidden" name="change" value="cancel" />
          <Button type="submit" variant="outline" size="sm" disabled={pending}>Cancel subscription</Button>
        </form>
      ) : null}
    </section>
  );
}
