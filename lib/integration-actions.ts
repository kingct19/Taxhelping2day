"use server";

import { revalidatePath } from "next/cache";
import { isOwnerOrAdmin } from "@/lib/access";
import { requireProfile } from "@/lib/auth";
import { reportError } from "@/lib/monitoring";
import { emailTemplateIds, readEmailTemplates } from "@/lib/email-templates";
import { readGoogleConfig } from "@/lib/integrations/config";
import { revokeGoogle } from "@/lib/integrations/google";
import { formatFrom, isMailbox, publishDeskTemplates, readResendConfig } from "@/lib/integrations/resend";
import { resendAccess, revokeResend } from "@/lib/integrations/resend-auth";
import { listMondayBoards, listMondayColumns, mondayConfig, saveMondayConfig } from "@/lib/integrations/monday";
import { writeConnection } from "@/lib/integrations/oauth";
import { getIntegrations, isProvider, type Provider } from "@/lib/integrations/repository";
import { listServiceItems, revokeQuickBooks, saveQuickBooksItem } from "@/lib/integrations/quickbooks";
import { isMondayField, mondayFields } from "@/lib/integrations/rules";
import { deliverInvoice, invoicingConnected, recordOfflinePayment, retryAlerts, type DeliveryMode } from "@/lib/integrations/invoicing";
import { disconnectStripe, requireStripeAccount, saveStripeDaysUntilDue } from "@/lib/integrations/stripe-connect";

async function requireOwner() {
  const staff = await requireProfile("staff");
  if (staff.staffRank !== "owner") throw new Error("Only an owner can change these connections.");
  return staff;
}

export async function disconnectIntegration(formData: FormData): Promise<void> {
  await requireOwner();
  const provider = String(formData.get("provider") ?? "");
  if (!isProvider(provider)) throw new Error("Unknown integration.");
  if (provider === "stripe") {
    await disconnectStripe();
    revalidatePath("/settings/integrations");
    return;
  }
  const current = await getIntegrations().readConnection(provider);
  try {
    await revokeTokens(provider, current?.token ?? null, current?.refresh ?? null);
  } catch (error) {
    reportError(`Could not revoke the ${provider} token on disconnect`, error);
  }
  await getIntegrations().deleteConnection(provider);
  revalidatePath("/settings/integrations");
}

async function revokeTokens(provider: Exclude<Provider, "stripe">, token: string | null, refresh: string | null): Promise<void> {
  switch (provider) {
    case "resend":
      if (refresh) await revokeResend(refresh);
      return;
    case "google":
      if (refresh || token) await revokeGoogle(refresh || token || "");
      return;
    case "quickbooks":
      if (refresh || token) await revokeQuickBooks(refresh || token || "");
      return;
    case "monday":
      return;
    default: {
      const unhandled: never = provider;
      throw new Error(`Unknown integration: ${String(unhandled)}`);
    }
  }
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
  revalidatePath("/settings/email-templates");
}

export async function saveEmailMessages(formData: FormData): Promise<void> {
  const staff = await requireProfile("staff");
  if (!isOwnerOrAdmin(staff)) throw new Error("Only an owner or admin can change these emails.");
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
  revalidatePath("/settings/email-templates");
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

export async function approveAndSendInvoice(profileId: string, returnId: string, mode: DeliveryMode): Promise<void> {
  const staff = await requireProfile("staff");
  if (!isOwnerOrAdmin(staff)) throw new Error("Only an owner or admin can send the invoice.");
  if (!(await invoicingConnected())) throw new Error("Connect QuickBooks or Stripe in Settings first.");
  await deliverInvoice(returnId, mode);
  revalidatePath(`/returns/${profileId}/${returnId}`);
  revalidatePath("/portal");
}

export async function recordInvoicePayment(profileId: string, returnId: string, invoiceId: string): Promise<void> {
  const staff = await requireProfile("staff");
  if (!isOwnerOrAdmin(staff)) throw new Error("Only an owner or admin can record a payment.");
  await recordOfflinePayment(returnId, invoiceId);
  revalidatePath(`/returns/${profileId}/${returnId}`);
  revalidatePath("/portal");
}

export async function saveStripeSettings(formData: FormData): Promise<void> {
  await requireOwner();
  await requireStripeAccount();
  const days = Number(String(formData.get("daysUntilDue") ?? ""));
  if (!Number.isInteger(days) || days < 0 || days > 365) throw new Error("Enter a due date between 0 and 365 days.");
  await saveStripeDaysUntilDue(days);
  revalidatePath("/settings/integrations");
}
