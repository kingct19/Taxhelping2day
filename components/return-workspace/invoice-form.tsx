import { BillingLogo } from "@/components/logos/billing-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { saveInvoiceRecord } from "@/lib/actions";
import { approveAndSendInvoice, recordInvoicePayment } from "@/lib/integration-actions";
import { formatDollars, returnFieldClass } from "@/lib/return-progress";
import { invoiceStatuses, type InvoiceStatus, type QuoteLine } from "@/lib/types";
import type { BillingDesk } from "@/lib/integrations/invoicing-provider";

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
  billing = null,
  canSendInvoice = false,
}: {
  profileId: string;
  returnId: string;
  invoice: { id?: string; amountCents: number; status: InvoiceStatus; instructions: string; lines?: QuoteLine[] } | null;
  billing?: BillingDesk | null;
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
        {billing ? <p className="text-xs text-muted-foreground">Saving keeps a draft in {billing.label}. An owner sends it to the client.</p> : null}
        <Button type="submit" variant="outline" size="sm" className="w-fit">Save invoice</Button>
      </form>
      {billing?.externalUrl ? (
        <Button nativeButton={false} variant="outline" size="sm" className="w-fit" render={<a href={billing.externalUrl} target="_blank" rel="noreferrer" />}>
          <BillingLogo provider={billing.provider} title="" data-icon="inline-start" />
          Open in {billing.label}
        </Button>
      ) : null}
      {billing && canSendInvoice && invoice && invoice.status !== "waived" && invoice.status !== "paid" ? (
        <div className="flex flex-wrap gap-2">
          <form action={approveAndSendInvoice.bind(null, profileId, returnId, "email")}>
            <Button type="submit" size="sm">{invoice.status === "sent" ? "Send again" : "Approve and email"}</Button>
          </form>
          {billing.provider === "stripe" && billing.cardLast4 ? (
            <form action={approveAndSendInvoice.bind(null, profileId, returnId, "card")}>
              <Button type="submit" size="sm" variant="outline">Charge card ending {billing.cardLast4}</Button>
            </form>
          ) : null}
          {billing.provider === "stripe" && invoice.id ? (
            <form action={recordInvoicePayment.bind(null, profileId, returnId, invoice.id)}>
              <Button type="submit" size="sm" variant="outline">Record cash or check</Button>
            </form>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
