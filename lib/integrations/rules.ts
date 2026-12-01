import type { FederalDirection } from "@/lib/return-desk";
import type { FilingJurisdiction, FilingStatus, InvoiceStatus, RequestBlock, RequestState } from "@/lib/types";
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

export function dataFolderKind(kind: string, returnId: string | null): "data" | "year" {
  if (kind === "photo_id" || !returnId) return "data";
  return "year";
}
