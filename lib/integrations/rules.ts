import { feeRateLabels } from "@/lib/fee-schedule";
import type { FederalDirection } from "@/lib/return-desk";
import type { FilingJurisdiction, FilingStatus, InvoiceStatus, QuoteLine, RequestBlock, RequestState } from "@/lib/types";
import type { Stage } from "@/lib/return-workflow";

export const mondayFields = ["name", "preparer", "finalStatus", "infoNeeded", "agi", "federal"] as const;
export type MondayField = (typeof mondayFields)[number];

export type MappedColumn = { id: string; title: string; type: string };

export function isMondayField(value: string): value is MondayField {
  return mondayFields.some((field) => field === value);
}

export function boardName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, " ");
  if (!trimmed) return "Client";
  if (trimmed.includes(",")) return trimmed.slice(0, 150);
  const parts = trimmed.split(" ");
  if (parts.length < 2) return trimmed.slice(0, 150);
  return `${parts[parts.length - 1]}, ${parts.slice(0, -1).join(" ")}`.slice(0, 150);
}

export function folderName(name: string): string {
  const cleaned = boardName(name.replace(/[\\/]/g, " ")).trim();
  return cleaned.slice(0, 120) || "Client";
}

export function parseDollars(raw: string): number | null {
  const trimmed = raw.trim().replace(/[$,]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [whole, fraction = ""] = trimmed.split(".");
  const cents = Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
  if (!Number.isSafeInteger(cents) || cents > 100_000_000_000) return null;
  return cents;
}

export function dollarsFromCents(cents: number): number {
  return cents / 100;
}

export function federalSignedDollars(direction: FederalDirection, cents: number): number {
  const amount = dollarsFromCents(cents);
  return direction === "refund" ? -amount : amount;
}

type FilingRow = { jurisdiction: FilingJurisdiction; status: FilingStatus };

export function filingBoardStatus(rows: FilingRow[]): "Transmitted" | "Rejected" | "Accepted" | null {
  if (rows.some((row) => row.status === "rejected")) return "Rejected";
  if (rows.some((row) => row.status === "transmitted")) return "Transmitted";
  const federal = rows.find((row) => row.jurisdiction === "federal");
  if (federal?.status === "accepted") return "Accepted";
  return null;
}

export function finalBoardStatus(input: {
  stage: Stage;
  preparerAssigned: boolean;
  filings: FilingRow[];
}): "Assigned" | "In Progress" | "Transmitted" | "Rejected" | "Accepted" | null {
  if (input.stage === "canceled") return null;
  const filing = filingBoardStatus(input.filings);
  if (filing) return filing;
  switch (input.stage) {
    case "preparation":
    case "review":
    case "approval":
    case "filing":
    case "delivery":
    case "renewal":
      return "In Progress";
    case "lead":
    case "onboarding":
    case "documents":
      return input.preparerAssigned ? "Assigned" : null;
    default: {
      const exhaustive: never = input.stage;
      return exhaustive;
    }
  }
}

export function infoNeededLabel(
  threads: { block: RequestBlock | null; state: RequestState | null }[],
): "Need Info" | "Obtained Docs" | null {
  const blocking = threads.filter((thread) => thread.block === "start" || thread.block === "filing");
  if (blocking.length === 0) return null;
  const waiting = blocking.some((thread) => thread.state !== "accepted" && thread.state !== "waived");
  return waiting ? "Need Info" : "Obtained Docs";
}

export function nextInvoiceStatus(input: {
  connected: boolean;
  requested: InvoiceStatus;
  current: InvoiceStatus | null;
}): InvoiceStatus {
  if (!input.connected || input.requested === "waived") return input.requested;
  if (input.current === "sent" || input.current === "paid") return input.current;
  return "draft";
}

export function mondayColumnValues(input: {
  columns: Partial<Record<MondayField, MappedColumn>>;
  name: string;
  preparer: string | null;
  finalStatus: string | null;
  infoNeeded: string | null;
  agi: number | null;
  federal: number | null;
}): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  const write = (field: MondayField, value: string | number | null) => {
    const column = input.columns[field];
    if (!column || value == null) return;
    values[column.id] = encodeColumn(column.type, value);
  };
  write("name", input.name);
  write("preparer", input.preparer);
  write("finalStatus", input.finalStatus);
  write("infoNeeded", input.infoNeeded);
  write("agi", input.agi);
  write("federal", input.federal);
  return values;
}

function encodeColumn(type: string, value: string | number): unknown {
  if (type === "status" || type === "color") return { label: String(value) };
  if (type === "numbers" || type === "numeric") return String(value);
  if (type === "long-text" || type === "long_text") return { text: String(value) };
  return String(value);
}

export type StripeLineDraft = { key: string; description: string; quantity: number; unitCents: number };

export function stripeLineItems(invoice: { amountCents: number; lines: QuoteLine[] }, fallback: string): StripeLineDraft[] {
  const priced = invoice.lines.filter((line) => !line.needsPrice && line.amountCents > 0);
  if (priced.length === 0) {
    return invoice.amountCents > 0 ? [{ key: "fee", description: fallback, quantity: 1, unitCents: invoice.amountCents }] : [];
  }
  return priced.map((line) => {
    const even = Number.isInteger(line.quantity) && line.quantity >= 1 && line.unitCents * line.quantity === line.amountCents;
    return {
      key: line.key,
      description: line.label.slice(0, 500),
      quantity: even ? line.quantity : 1,
      unitCents: even ? line.unitCents : line.amountCents,
    };
  });
}

export function stripeProductFor(lineKey: string): { key: string; name: string } {
  if (lineKey === "bookkeepingFull") return { key: lineKey, name: "Bookkeeping per month, full service" };
  const rate = feeRateLabels.find((item) => item.key === lineKey);
  return rate ? { key: rate.key, name: rate.label } : { key: "custom", name: "Other services" };
}

export function stripeLinesFingerprint(lines: StripeLineDraft[]): string {
  return lines.map((line) => `${line.key}:${line.quantity}:${line.unitCents}:${line.description}`).join("|");
}

export const stripeInvoiceStatuses = ["draft", "open", "paid", "uncollectible", "void"] as const;
export type StripeInvoiceStatus = (typeof stripeInvoiceStatuses)[number];

export function isStripeInvoiceStatus(value: unknown): value is StripeInvoiceStatus {
  return stripeInvoiceStatuses.some((status) => status === value);
}

export function portalStatusFromStripe(status: StripeInvoiceStatus, amountRemaining: number): "draft" | "sent" | "paid" | null {
  switch (status) {
    case "draft":
      return "draft";
    case "open":
      return amountRemaining <= 0 ? "paid" : "sent";
    case "paid":
      return "paid";
    case "uncollectible":
    case "void":
      return null;
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

const payHosts = ["connect.intuit.com", "invoice.stripe.com", "pay.stripe.com"];

export function customerPayUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    if (!payHosts.includes(url.hostname) && !url.hostname.endsWith(".intuit.com")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function dataFolderKind(kind: string, returnId: string | null): "data" | "year" {
  if (kind === "photo_id" || !returnId) return "data";
  return "year";
}
