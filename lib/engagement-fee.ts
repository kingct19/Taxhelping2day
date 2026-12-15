import type { IntegrationLink } from "@/lib/integrations/repository";

export const engagementFeePurpose = "engagement-fee";

export const engagementFeeStatuses = ["sent", "paid", "refund_due", "refunded", "void"] as const;
export type EngagementFeeStatus = (typeof engagementFeeStatuses)[number];

export type EngagementFee = {
  status: EngagementFeeStatus;
  amountCents: number;
  paidCents: number;
  refundedCents: number;
  paymentUrl: string | null;
};

function count(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0;
}

export function engagementFeeFromLink(link: IntegrationLink): EngagementFee {
  const status = engagementFeeStatuses.find((item) => item === link.meta.status) ?? "sent";
  const url = link.meta.paymentUrl ?? link.meta.hostedUrl;
  return {
    status,
    amountCents: count(link.meta.amountCents),
    paidCents: count(link.meta.paidCents),
    refundedCents: count(link.meta.refundedCents),
    paymentUrl: typeof url === "string" && url ? url : null,
  };
}

function money(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

export function engagementFeeLabel(fee: EngagementFee): string {
  switch (fee.status) {
    case "sent":
      return `Engagement fee of ${money(fee.amountCents)} sent and not paid yet.`;
    case "paid":
      return `Engagement fee paid. ${money(fee.paidCents)} is credited to the first service invoice.`;
    case "refund_due":
      return `The client canceled. Refund ${money(fee.refundedCents)} in QuickBooks and keep ${money(fee.paidCents - fee.refundedCents)}, then mark it refunded here.`;
    case "refunded":
      return `Engagement fee refunded after cancellation. ${money(fee.paidCents - fee.refundedCents)} was kept.`;
    case "void":
      return "The engagement fee invoice was voided.";
    default: {
      const exhaustive: never = fee.status;
      return exhaustive;
    }
  }
}
