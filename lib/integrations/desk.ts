import { readGoogleConfig, readMondayConfig, readQuickBooksConfig, readStripeConfig, defaultDaysUntilDue } from "@/lib/integrations/config";
import { defaultEmailTemplates, type EmailTemplates } from "@/lib/email-templates";
import { listResendDomains, parseFromHeader, readResendConfig, type ResendDomain } from "@/lib/integrations/resend";
import { resendAccess } from "@/lib/integrations/resend-auth";
import { listMondayBoards, listMondayColumns, type MondayBoard, type MondayColumn } from "@/lib/integrations/monday";
import { appConfigured, needsReconnect, providerLabel } from "@/lib/integrations/oauth";
import { getIntegrations, type Provider } from "@/lib/integrations/repository";
import { listServiceItems, quickBooksEnvironment, type QuickBooksItem } from "@/lib/integrations/quickbooks";
import { mondayFields, type MondayField } from "@/lib/integrations/rules";
import { stripeDashboardUrl } from "@/lib/integrations/stripe-connect";

export type IntegrationDesk = {
  owner: boolean;
  notice: string | null;
  google: { configured: boolean; connected: boolean; needsReconnect: boolean; label: string; backupFolderId: string };
  monday: {
    configured: boolean;
    connected: boolean;
    needsReconnect: boolean;
    label: string;
    boardId: string;
    boardName: string;
    boards: MondayBoard[];
    columns: MondayColumn[];
    mapping: Partial<Record<MondayField, string>>;
    error: string | null;
  };
  quickbooks: {
    configured: boolean;
    connected: boolean;
    needsReconnect: boolean;
    label: string;
    environment: "sandbox" | "production";
    itemId: string;
    itemName: string;
    items: QuickBooksItem[];
    error: string | null;
  };
  stripe: {
    configured: boolean;
    connected: boolean;
    label: string;
    livemode: boolean;
    webhookMissing: boolean;
    daysUntilDue: number;
    templateUrl: string | null;
  };
  resend: {
    configured: boolean;
    connected: boolean;
    needsReconnect: boolean;
    fromName: string;
    fromEmail: string;
    templates: EmailTemplates;
    published: boolean;
    domains: ResendDomain[];
  };
  failures: { provider: Provider; label: string; error: string }[];
};

function blankDesk(owner: boolean, notice: string): IntegrationDesk {
  return {
    owner,
    notice,
    google: { configured: appConfigured("google"), connected: false, needsReconnect: false, label: "", backupFolderId: "" },
    monday: { configured: appConfigured("monday"), connected: false, needsReconnect: false, label: "", boardId: "", boardName: "", boards: [], columns: [], mapping: {}, error: null },
    quickbooks: { configured: appConfigured("quickbooks"), connected: false, needsReconnect: false, label: "", environment: quickBooksEnvironment(), itemId: "", itemName: "", items: [], error: null },
    stripe: { configured: appConfigured("stripe"), connected: false, label: "", livemode: false, webhookMissing: false, daysUntilDue: defaultDaysUntilDue, templateUrl: null },
    resend: { configured: appConfigured("resend"), connected: false, needsReconnect: false, fromName: "", fromEmail: "", templates: defaultEmailTemplates(), published: false, domains: [] },
    failures: [],
  };
}

export async function loadIntegrationDesk(owner: boolean, error: string | null): Promise<IntegrationDesk> {
  let connections: Awaited<ReturnType<ReturnType<typeof getIntegrations>["listConnections"]>> = [];
  try {
    connections = await getIntegrations().listConnections();
  } catch {
    return blankDesk(owner, "The integrations tables are not available yet. Apply the latest database migration, then reload.");
  }
  const google = connections.find((row) => row.provider === "google");
  const monday = connections.find((row) => row.provider === "monday");
  const books = connections.find((row) => row.provider === "quickbooks");
  const stripe = connections.find((row) => row.provider === "stripe");
  const stripeSettings = readStripeConfig(stripe?.config);
  const mondaySettings = readMondayConfig(monday?.config);
  const bookSettings = readQuickBooksConfig(books?.config);
  const googleSettings = readGoogleConfig(google?.config);
  const resend = connections.find((row) => row.provider === "resend");
  const resendSettings = readResendConfig(resend?.config);
  const environmentFrom = process.env.EMAIL_FROM ? parseFromHeader(process.env.EMAIL_FROM) : { fromName: "", fromEmail: "" };
  let boards: MondayBoard[] = [];
  let columns: MondayColumn[] = [];
  let mondayError: string | null = null;
  if (monday?.token || monday?.refresh) {
    try {
      if (!mondaySettings.boardId) boards = await listMondayBoards();
      else columns = await listMondayColumns(mondaySettings.boardId);
    } catch (caught) {
      mondayError = caught instanceof Error ? caught.message : "Monday could not be read.";
    }
  }
  let items: QuickBooksItem[] = [];
  let booksError: string | null = null;
  if ((books?.token || books?.refresh) && bookSettings.realmId && !bookSettings.itemId) {
    try {
      items = await listServiceItems();
    } catch (caught) {
      booksError = caught instanceof Error ? caught.message : "QuickBooks could not be read.";
    }
  }
  const pushes = await getIntegrations().listPushes();
  return {
    owner,
    notice: noticeFor(error),
    google: {
      configured: appConfigured("google"),
      connected: Boolean(google?.token || google?.refresh),
      needsReconnect: needsReconnect(google ?? null),
      label: googleSettings.rootFolderName || google?.accountLabel || "",
      backupFolderId: googleSettings.backupFolderId,
    },
    monday: {
      configured: appConfigured("monday"),
      connected: Boolean(monday?.token || monday?.refresh),
      needsReconnect: needsReconnect(monday ?? null),
      label: monday?.accountLabel || "",
      boardId: mondaySettings.boardId,
      boardName: mondaySettings.boardName,
      boards,
      columns,
      mapping: Object.fromEntries(mondayFields.flatMap((field) => {
        const column = mondaySettings.columns[field];
        return column ? [[field, column.id]] : [];
      })),
      error: mondayError,
    },
    quickbooks: {
      configured: appConfigured("quickbooks"),
      connected: Boolean(books?.token || books?.refresh),
      needsReconnect: needsReconnect(books ?? null),
      label: books?.accountLabel || "",
      environment: quickBooksEnvironment(),
      itemId: bookSettings.itemId,
      itemName: bookSettings.itemName,
      items,
      error: booksError,
    },
    stripe: {
      configured: appConfigured("stripe"),
      connected: Boolean(stripe && stripeSettings.accountId),
      label: stripe?.accountLabel || "",
      livemode: stripeSettings.livemode,
      webhookMissing: Boolean(stripe && stripeSettings.accountId && !stripe.token && !process.env.STRIPE_WEBHOOK_SECRET?.trim()),
      daysUntilDue: stripeSettings.daysUntilDue,
      templateUrl: stripe && stripeSettings.accountId ? stripeDashboardUrl(stripeSettings, "/settings/billing/invoice") : null,
    },
    resend: {
      configured: appConfigured("resend"),
      connected: Boolean(resend?.token || resend?.refresh),
      needsReconnect: needsReconnect(resend ?? null),
      fromName: resendSettings.fromName || environmentFrom.fromName,
      fromEmail: resendSettings.fromEmail || environmentFrom.fromEmail,
      templates: resendSettings.templates,
      published: resendSettings.published,
      domains: await resendDomains(Boolean(resend?.token || resend?.refresh)),
    },
    failures: pushes.filter((push) => push.status === "failed").slice(0, 20).map((push) => ({
      provider: push.provider,
      label: providerLabel(push.provider),
      error: push.error,
    })),
  };
}

async function resendDomains(connected: boolean): Promise<ResendDomain[]> {
  if (!connected) return [];
  try {
    return await listResendDomains(await resendAccess());
  } catch (error) {
    console.error(error);
    return [];
  }
}

function noticeFor(error: string | null): string | null {
  switch (error) {
    case null:
      return null;
    case "owner":
      return "Only an owner can connect these accounts.";
    case "denied":
      return "The sign-in was cancelled.";
    case "google":
      return "Google Drive did not connect. Check the Google app credentials and try again.";
    case "monday":
      return "Monday did not connect. Check the Monday app credentials and try again.";
    case "quickbooks":
      return "QuickBooks did not connect. Check the Intuit app credentials and try again.";
    case "resend":
      return "Resend did not connect. Sign in again.";
    case "stripe":
      return "Stripe did not connect. Check the Stripe Connect settings and try again.";
    case "invoicing":
      return "Only one invoicing account can be connected at a time. Disconnect the other one first.";
    default:
      return "The connection could not be finished.";
  }
}
