"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { confirmEngagementFeeRefund } from "@/lib/actions";
import { engagementFeeLabel, type EngagementFee } from "@/lib/engagement-fee";
import type { FormResult } from "@/lib/types";

export function EngagementFeeCard({ profileId, fee, canRecordRefund }: { profileId: string; fee: EngagementFee; canRecordRefund: boolean }) {
  const [state, action, pending] = useActionState<FormResult>(async () => confirmEngagementFeeRefund(profileId), { error: null });

  return (
    <section className="grid gap-2 rounded-xl border bg-card p-4 text-sm">
      <h2 className="font-medium">Engagement fee</h2>
      <p className="text-muted-foreground">{engagementFeeLabel(fee)}</p>
      {fee.status === "sent" && fee.paymentUrl ? (
        <a className="w-fit underline underline-offset-4" href={fee.paymentUrl} target="_blank" rel="noreferrer">Open the invoice</a>
      ) : null}
      {state.error ? <p role="alert" className="text-destructive">{state.error}</p> : null}
      {fee.status === "refund_due" && canRecordRefund ? (
        <form action={action}>
          <Button type="submit" size="sm" disabled={pending}>Mark refunded</Button>
        </form>
      ) : null}
    </section>
  );
}
