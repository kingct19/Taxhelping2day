import { isMondayField, mondayFields, type MappedColumn, type MondayField } from "@/lib/integrations/rules";

export type MondayConfig = {
  boardId: string;
  boardName: string;
  columns: Partial<Record<MondayField, MappedColumn>>;
};

export type GoogleConfig = { rootFolderId: string; rootFolderName: string; backupFolderId: string };
export type QuickBooksConfig = { realmId: string; itemId: string; itemName: string };
export type StripeConfig = { accountId: string; livemode: boolean; daysUntilDue: number; webhookEndpointId: string };

export const defaultDaysUntilDue = 14;

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

export function readMondayConfig(value: unknown): MondayConfig {
  const row = record(value);
  const columnsRaw = record(row.columns);
  const columns: MondayConfig["columns"] = {};
  for (const field of mondayFields) {
    const column = record(columnsRaw[field]);
    if (typeof column.id === "string" && column.id && typeof column.type === "string") {
      columns[field] = {
        id: column.id,
        title: typeof column.title === "string" ? column.title : column.id,
        type: column.type,
      };
    }
  }
  return {
    boardId: typeof row.boardId === "string" ? row.boardId : "",
    boardName: typeof row.boardName === "string" ? row.boardName : "",
    columns,
  };
}

export function readGoogleConfig(value: unknown): GoogleConfig {
  const row = record(value);
  return {
    rootFolderId: typeof row.rootFolderId === "string" ? row.rootFolderId : "",
    rootFolderName: typeof row.rootFolderName === "string" ? row.rootFolderName : "",
    backupFolderId: typeof row.backupFolderId === "string" ? row.backupFolderId : "",
  };
}

export function readQuickBooksConfig(value: unknown): QuickBooksConfig {
  const row = record(value);
  return {
    realmId: typeof row.realmId === "string" ? row.realmId : "",
    itemId: typeof row.itemId === "string" ? row.itemId : "",
    itemName: typeof row.itemName === "string" ? row.itemName : "",
  };
}

export function readStripeConfig(value: unknown): StripeConfig {
  const row = record(value);
  const days = typeof row.daysUntilDue === "number" && Number.isInteger(row.daysUntilDue) ? row.daysUntilDue : defaultDaysUntilDue;
  return {
    accountId: typeof row.accountId === "string" && row.accountId.startsWith("acct_") ? row.accountId : "",
    livemode: row.livemode === true,
    daysUntilDue: Math.min(Math.max(days, 0), 365),
    webhookEndpointId: typeof row.webhookEndpointId === "string" && row.webhookEndpointId.startsWith("we_") ? row.webhookEndpointId : "",
  };
}

export function columnFromForm(field: string): MondayField | null {
  return isMondayField(field) ? field : null;
}
