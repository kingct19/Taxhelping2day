"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";
import { listMondayBoards, listMondayColumns, mondayConfig, saveMondayConfig } from "@/lib/integrations/monday";
import { isProvider } from "@/lib/integrations/repository";
import { getIntegrations } from "@/lib/integrations/repository";
import { listServiceItems, saveQuickBooksItem } from "@/lib/integrations/quickbooks";
import { isMondayField, mondayFields } from "@/lib/integrations/rules";
import { deliverQuickBooksInvoice, quickBooksConnected, retryAlerts } from "@/lib/integrations/sync";

async function requireOwner() {
  const staff = await requireProfile("staff");
  if (staff.staffRank !== "owner") throw new Error("Only an owner can change these connections.");
  return staff;
}

export async function disconnectIntegration(formData: FormData): Promise<void> {
  await requireOwner();
  const provider = String(formData.get("provider") ?? "");
  if (!isProvider(provider)) throw new Error("Unknown integration.");
  await getIntegrations().deleteConnection(provider);
  revalidatePath("/settings/integrations");
}

export async function saveMondayBoard(formData: FormData): Promise<void> {
  await requireOwner();
  const boardId = String(formData.get("boardId") ?? "");
  const boards = await listMondayBoards();
  const board = boards.find((item) => item.id === boardId);
  if (!board) throw new Error("Choose a Monday board.");
  const current = await mondayConfig();
  await saveMondayConfig({ boardId: board.id, boardName: board.name, columns: current?.columns ?? {} });
  revalidatePath("/settings/integrations");
}

export async function saveMondayColumns(formData: FormData): Promise<void> {
  await requireOwner();
  const current = await mondayConfig();
  if (!current?.boardId) throw new Error("Choose a Monday board first.");
  const available = await listMondayColumns(current.boardId);
  const columns = { ...current.columns };
  for (const field of mondayFields) {
    const id = String(formData.get(field) ?? "");
    if (!id) {
      delete columns[field];
      continue;
    }
    const column = available.find((item) => item.id === id);
    if (!column || !isMondayField(field)) throw new Error("Choose a column from the Monday board.");
    columns[field] = { id: column.id, title: column.title, type: column.type };
  }
  await saveMondayConfig({ ...current, columns });
  revalidatePath("/settings/integrations");
}

export async function saveQuickBooksServiceItem(formData: FormData): Promise<void> {
  await requireOwner();
  const itemId = String(formData.get("itemId") ?? "");
  const items = await listServiceItems();
  const item = items.find((row) => row.id === itemId);
  if (!item) throw new Error("Choose a QuickBooks service item.");
  await saveQuickBooksItem(item.id, item.name);
  revalidatePath("/settings/integrations");
}

export async function retryIntegrationPushes(formData: FormData): Promise<void> {
  const staff = await requireProfile("staff");
  const profileId = String(formData.get("profileId") ?? "");
  const returnId = String(formData.get("returnId") ?? "");
  if (!profileId || !returnId) throw new Error("Return not found.");
  await retryAlerts(profileId, returnId, staff.staffRank === "owner");
  revalidatePath(`/returns/${profileId}/${returnId}`);
}

export async function approveAndSendInvoice(profileId: string, returnId: string): Promise<void> {
  const staff = await requireProfile("staff");
  if (staff.staffRank !== "owner") throw new Error("Only an owner can send the QuickBooks invoice.");
  if (!(await quickBooksConnected())) throw new Error("QuickBooks is not connected.");
  await deliverQuickBooksInvoice(returnId);
  revalidatePath(`/returns/${profileId}/${returnId}`);
  revalidatePath("/portal");
}
