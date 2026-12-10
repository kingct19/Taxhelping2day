import { QuickBooksLogo } from "@/components/logos/quickbooks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { saveInvoiceRecord } from "@/lib/actions";
import { approveAndSendInvoice } from "@/lib/integration-actions";
import { formatDollars, returnFieldClass } from "@/lib/return-progress";
import { invoiceStatuses, type InvoiceStatus, type QuoteLine } from "@/lib/types";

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
  invoice: { id?: string; amountCents: number; status: InvoiceStatus; instructions: string; lines?: QuoteLine[] } | null;
  quickBooks?: boolean;
  quickBooksHref?: string | null;
  canSendInvoice?: boolean;
}) {
  const lines = invoice?.lines ?? [];
  const total = lines.reduce((sum, line) => sum + (line.needsPrice ? 0 : line.amountCents), 0);
  return (
    <div className="grid gap-3">
      <form action={saveInvoiceRecord.bind(null, profileId, returnId)} className="grid gap-3 text-sm">
        {invoice ? <input type="hidden" name="invoiceId" value={invoice.id} /> : null}
        {lines.length > 0 ? (
          <div className="grid gap-2">
            {lines.map((line) => (
              <label key={line.key} className="grid gap-1">
                <span>{line.label}{line.needsPrice ? " · set a price" : ""}</span>
                <input type="hidden" name="lineKey" value={line.key} />
                <input type="hidden" name="lineLabel" value={line.label} />
                <input type="hidden" name="lineQuantity" value={line.quantity} />
                <input type="hidden" name="lineCalculated" value={line.source === "staff" ? "" : String(line.amountCents)} />
                <Input name="lineAmount" inputMode="decimal" defaultValue={line.needsPrice ? "" : formatDollars(line.amountCents)} placeholder="0.00" required />
              </label>
            ))}
            <p className="text-sm">Total ${formatDollars(total)}</p>
          </div>
        ) : (
          <label className="grid gap-1">
            Fee
            <Input name="amount" inputMode="decimal" defaultValue={invoice ? formatDollars(invoice.amountCents) : ""} placeholder="0.00" required />
          </label>
        )}
        <label className="grid gap-1">
          Add a charge
          <Input name="extraLabel" maxLength={120} placeholder="Late fee, extension, or another charge" />
          <Input name="extraAmount" inputMode="decimal" placeholder="0.00" />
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
