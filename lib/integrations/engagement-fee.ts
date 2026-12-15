import { engagementFeeFromLink, type EngagementFee } from "@/lib/engagement-fee";
import { activeInvoicingProvider } from "@/lib/integrations/invoicing-provider";
import {
  markQuickBooksFeeRefunded,
  quickBooksFeeLink,
  refreshQuickBooksEngagementFees,
  refundQuickBooksEngagementFee,
  sendQuickBooksEngagementFee,
} from "@/lib/integrations/quickbooks-engagement-fee";
import { refreshStripeEngagementFees, refundStripeEngagementFee, sendStripeEngagementFee, stripeFeeLink } from "@/lib/integrations/stripe-engagement-fee";
import { getStore } from "@/lib/store";

export async function sendEngagementFee(profileId: string): Promise<void> {
  try {
    const provider = await activeInvoicingProvider();
    if (!provider) return;
    const amountCents = (await getStore().getFilingCatalog()).rates.engagementFee;
    if (amountCents <= 0) return;
    switch (provider) {
      case "quickbooks":
        return await sendQuickBooksEngagementFee(profileId, amountCents);
      case "stripe":
        return await sendStripeEngagementFee(profileId, amountCents);
      default: {
        const exhaustive: never = provider;
        return exhaustive;
      }
    }
  } catch (error) {
    console.error(error);
  }
}

export async function refundEngagementFee(profileId: string): Promise<void> {
  try {
    const provider = await activeInvoicingProvider();
    switch (provider) {
      case null:
        return;
      case "quickbooks":
        return await refundQuickBooksEngagementFee(profileId);
      case "stripe":
        return await refundStripeEngagementFee(profileId);
      default: {
        const exhaustive: never = provider;
        return exhaustive;
      }
    }
  } catch (error) {
    console.error(error);
  }
}

export async function refreshEngagementFees(): Promise<void> {
  const provider = await activeInvoicingProvider();
  switch (provider) {
    case null:
      return;
    case "quickbooks":
      return refreshQuickBooksEngagementFees();
    case "stripe":
      return refreshStripeEngagementFees();
    default: {
      const exhaustive: never = provider;
      return exhaustive;
    }
  }
}

export async function readEngagementFee(profileId: string): Promise<EngagementFee | null> {
  const provider = await activeInvoicingProvider();
  switch (provider) {
    case null:
      return null;
    case "quickbooks": {
      const link = await quickBooksFeeLink(profileId);
      return link ? engagementFeeFromLink(link) : null;
    }
    case "stripe": {
      const link = await stripeFeeLink(profileId);
      return link ? engagementFeeFromLink(link) : null;
    }
    default: {
      const exhaustive: never = provider;
      return exhaustive;
    }
  }
}

export async function markEngagementFeeRefunded(profileId: string): Promise<void> {
  await markQuickBooksFeeRefunded(profileId);
}
