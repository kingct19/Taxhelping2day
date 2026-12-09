"use client";

import type { ReactElement } from "react";
import { InvoiceForm } from "@/components/return-workspace/invoice-form";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { InvoiceStatus } from "@/lib/types";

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
  invoice: { amountCents: number; status: InvoiceStatus; instructions: string } | null;
  quickBooks?: boolean;
  quickBooksHref?: string | null;
  canSendInvoice?: boolean;
}) {
  const controlled = open !== undefined ? { open, onOpenChange } : {};
  return (
    <Dialog {...controlled}>
      {trigger ? <DialogTrigger render={trigger} /> : null}
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invoice</DialogTitle>
          <DialogDescription>Approve the draft estimate, then collect payment before preparation.</DialogDescription>
        </DialogHeader>
        <InvoiceForm profileId={profileId} returnId={returnId} invoice={invoice} quickBooks={quickBooks} quickBooksHref={quickBooksHref} canSendInvoice={canSendInvoice} />
      </DialogContent>
    </Dialog>
  );
}
