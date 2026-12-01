import { QuickBooksLogo } from "@/components/logos/quickbooks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { saveInvoiceRecord } from "@/lib/actions";
import { approveAndSendInvoice } from "@/lib/integration-actions";
import { formatDollars, returnFieldClass } from "@/lib/return-progress";
import { invoiceStatuses, type InvoiceStatus } from "@/lib/types";

function invoiceStatusLabel(status: InvoiceStatus): string {
  switch (status) {
    case "draft":
      return "Draft";
    case "sent":
      return "Sent";
    case "paid":
      return "Paid";
    case "waived":
      return "Waived";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function InvoiceForm({
  profileId,
  returnId,
  invoice,
  quickBooks = false,
  quickBooksHref = null,
  canSendInvoice = false,
}: {
  profileId: string;
  returnId: string;
  invoice: { amountCents: number; status: InvoiceStatus; instructions: string } | null;
  quickBooks?: boolean;
  quickBooksHref?: string | null;
  canSendInvoice?: boolean;
}) {
  return (
    <div className="grid gap-3">
      <form action={saveInvoiceRecord.bind(null, profileId, returnId)} className="grid gap-2 text-sm">
        <label className="grid gap-1">
          Fee
          <Input name="amount" inputMode="decimal" defaultValue={invoice ? formatDollars(invoice.amountCents) : ""} placeholder="0.00" required />
        </label>
        <label className="grid gap-1">
          Invoice status
          <select className={returnFieldClass} name="status" defaultValue={invoice?.status ?? "draft"}>
            {invoiceStatuses.map((status) => (
              <option key={status} value={status}>{invoiceStatusLabel(status)}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          Payment instructions
          <Textarea name="instructions" maxLength={1000} defaultValue={invoice?.instructions ?? ""} placeholder="How the client should pay." rows={2} />
        </label>
        {quickBooks ? <p className="text-xs text-muted-foreground">Saving keeps a draft in QuickBooks. An owner sends the email.</p> : null}
        <Button type="submit" variant="outline" size="sm" className="w-fit">Save invoice</Button>
      </form>
      {quickBooksHref ? (
        <Button nativeButton={false} variant="outline" size="sm" className="w-fit" render={<a href={quickBooksHref} target="_blank" rel="noreferrer" />}>
          <QuickBooksLogo title="" data-icon="inline-start" />
          Open in QuickBooks
        </Button>
      ) : null}
      {quickBooks && canSendInvoice && invoice && invoice.status !== "waived" ? (
        <form action={approveAndSendInvoice.bind(null, profileId, returnId)}>
          <Button type="submit" size="sm">Approve and send</Button>
        </form>
      ) : null}
    </div>
  );
}
