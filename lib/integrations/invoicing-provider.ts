import { quickBooksConfig } from "@/lib/integrations/quickbooks";
import type { Provider } from "@/lib/integrations/repository";
import { stripeConfig } from "@/lib/integrations/stripe-connect";

export const invoicingProviders = ["quickbooks", "stripe"] as const;
export type InvoicingProvider = (typeof invoicingProviders)[number];

export type BillingDesk = {
  provider: InvoicingProvider;
  label: string;
  externalUrl: string | null;
  cardLast4: string | null;
};

export function invoicingProviderLabel(provider: InvoicingProvider): string {
  switch (provider) {
    case "quickbooks":
      return "QuickBooks";
    case "stripe":
      return "Stripe";
    default: {
      const exhaustive: never = provider;
      return exhaustive;
    }
  }
}

export async function activeInvoicingProvider(): Promise<InvoicingProvider | null> {
  const [books, stripe] = await Promise.all([quickBooksConfig(), stripeConfig()]);
  if (stripe) return "stripe";
  if (books?.realmId) return "quickbooks";
  return null;
}

export function invoicingConflictMessage(wanted: Provider, active: InvoicingProvider | null): string | null {
  if (wanted !== "quickbooks" && wanted !== "stripe") return null;
  if (!active || active === wanted) return null;
  return `Disconnect ${invoicingProviderLabel(active)} first. Only one invoicing account can be connected at a time.`;
}
