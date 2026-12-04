"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";
import { emailTemplateIds, readEmailTemplates } from "@/lib/email-templates";
import { readGoogleConfig } from "@/lib/integrations/config";
import { formatFrom, isMailbox, publishDeskTemplates, readResendConfig } from "@/lib/integrations/resend";
import { resendAccess, revokeResend } from "@/lib/integrations/resend-auth";
import { listMondayBoards, listMondayColumns, mondayConfig, saveMondayConfig } from "@/lib/integrations/monday";
import { writeConnection } from "@/lib/integrations/oauth";
import { getIntegrations, isProvider } from "@/lib/integrations/repository";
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
  if (provider === "resend") {
    const current = await getIntegrations().readConnection("resend");
    if (current?.refresh) {
      try {
        await revokeResend(current.refresh);
      } catch (error) {
        console.error(error);
      }
    }
  }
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

export async function saveGoogleBackupFolder(formData: FormData): Promise<void> {
  await requireOwner();
  const connection = await getIntegrations().readConnection("google");
  if (!connection) throw new Error("Google Drive is not connected.");
  const current = readGoogleConfig(connection.config);
  const backupFolderId = String(formData.get("backupFolderId") ?? "").trim();
  await writeConnection({ ...connection, config: { ...current, backupFolderId }, updatedAt: new Date().toISOString() });
  revalidatePath("/settings/integrations");
}

export async function saveResend(formData: FormData): Promise<void> {
  await requireOwner();
  const current = await getIntegrations().readConnection("resend");
  if (!current?.token && !current?.refresh) throw new Error("Connect Resend first.");
  const fromName = String(formData.get("fromName") ?? "").trim().slice(0, 80);
  const fromEmail = String(formData.get("fromEmail") ?? "").trim();
  if (!isMailbox(fromEmail)) throw new Error("Enter the address these emails should come from.");
  const from = formatFrom({ fromName, fromEmail });
  const templates = readResendConfig(current.config).templates;
  await publishDeskTemplates(await resendAccess(), from, templates);
  const fresh = await getIntegrations().readConnection("resend");
  if (!fresh) throw new Error("Connect Resend first.");
  await getIntegrations().writeConnection({
    ...fresh,
    accountLabel: from.slice(0, 200),
    config: { fromName, fromEmail, templates, published: true },
    updatedAt: new Date().toISOString(),
  });
  revalidatePath("/settings/integrations");
  revalidatePath("/settings/notifications");
  revalidatePath("/settings/saved-replies");
}

export async function saveEmailMessages(formData: FormData): Promise<void> {
  const staff = await requireProfile("staff");
  if (staff.staffRank !== "owner") throw new Error("Only an owner can change these emails.");
  const current = await getIntegrations().readConnection("resend");
  const config = readResendConfig(current?.config);
  const submitted = Object.fromEntries(emailTemplateIds.flatMap((id) => {
    if (!formData.has(`subject_${id}`)) return [];
    return [[id, { subject: String(formData.get(`subject_${id}`) ?? ""), body: String(formData.get(`body_${id}`) ?? "") }]];
  }));
  const templates = readEmailTemplates({ ...config.templates, ...submitted });
  let published = false;
  if ((current?.token || current?.refresh) && config.fromEmail) {
    await publishDeskTemplates(await resendAccess(), formatFrom(config), templates);
    published = true;
  }
  const fresh = (await getIntegrations().readConnection("resend")) ?? current;
  const kept = readResendConfig(fresh?.config);
  await getIntegrations().writeConnection({
    provider: "resend",
    token: fresh?.token ?? null,
    refresh: fresh?.refresh ?? null,
    expiresAt: fresh?.expiresAt ?? null,
    accountLabel: fresh?.accountLabel || (kept.fromEmail ? formatFrom(kept).slice(0, 200) : "Resend"),
    config: { fromName: kept.fromName, fromEmail: kept.fromEmail, templates, published },
    updatedAt: new Date().toISOString(),
  });
  revalidatePath("/settings/saved-replies");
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
