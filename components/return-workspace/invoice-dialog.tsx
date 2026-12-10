"use client";

import type { ReactElement } from "react";
import { InvoiceForm } from "@/components/return-workspace/invoice-form";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { InvoiceStatus, QuoteLine } from "@/lib/types";

export function InvoiceDialog({
  trigger,
  open,
  onOpenChange,
  profileId,
  returnId,
  invoice,
  quickBooks = false,
  quickBooksHref = null,
  canSendInvoice = false,
}: {
  trigger?: ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  profileId: string;
  returnId: string;
  invoice: { id?: string; amountCents: number; status: InvoiceStatus; instructions: string; lines?: QuoteLine[] } | null;
  quickBooks?: boolean;
  quickBooksHref?: string | null;
  canSendInvoice?: boolean;
}) {
  const controlled = open !== undefined ? { open, onOpenChange } : {};
  return (
    <Dialog {...controlled}>
      {trigger ? <DialogTrigger render={trigger} /> : null}
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Invoice</DialogTitle>
          <DialogDescription>The draft comes from the price list. Change a line if this engagement needs a different fee, then approve it before the client pays.</DialogDescription>
        </DialogHeader>
        <InvoiceForm profileId={profileId} returnId={returnId} invoice={invoice} quickBooks={quickBooks} quickBooksHref={quickBooksHref} canSendInvoice={canSendInvoice} />
      </DialogContent>
    </Dialog>
  );
}
