import { readQuickBooksConfig, type QuickBooksConfig } from "@/lib/integrations/config";
import { appConfigured, currentAccess, readOauthState, redirectUri, saveOauthState, tokenPair, writeConnection } from "@/lib/integrations/oauth";
import { retireCompanyLinks } from "@/lib/integrations/quickbooks-links";
import { getIntegrations, type StoredConnection } from "@/lib/integrations/repository";
import { customerPayUrl } from "@/lib/integrations/rules";
import { providerFetch } from "@/lib/provider-fetch";

export type QuickBooksItem = { id: string; name: string };

export function quickBooksConfigured(): boolean {
  return appConfigured("quickbooks");
}

export function quickBooksEnvironment(): "sandbox" | "production" {
  return process.env.INTUIT_ENVIRONMENT === "production" ? "production" : "sandbox";
}

export function quickBooksInvoiceHref(invoiceId: string, realmId: string): string {
  const host = quickBooksEnvironment() === "production" ? "https://app.qbo.intuit.com" : "https://app.sandbox.qbo.intuit.com";
  const url = new URL("/app/invoice", host);
  url.searchParams.set("txnId", invoiceId);
  url.searchParams.set("companyId", realmId);
  return url.toString();
}

export async function quickBooksAuthorizeUrl(origin: string): Promise<string> {
  const state = await saveOauthState("quickbooks");
  const url = new URL("https://appcenter.intuit.com/connect/oauth2");
  url.searchParams.set("client_id", process.env.INTUIT_CLIENT_ID ?? "");
  url.searchParams.set("redirect_uri", redirectUri(origin, "quickbooks"));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "com.intuit.quickbooks.accounting");
  url.searchParams.set("state", state);
  return url.toString();
}

export async function finishQuickBooks(origin: string, code: string, state: string, realmId: string): Promise<void> {
  await readOauthState(state, "quickbooks");
  if (!realmId) throw new Error("QuickBooks did not return a company.");
  const tokens = await intuitToken({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri(origin, "quickbooks"),
  });
  const previous = readQuickBooksConfig((await getIntegrations().readConnection("quickbooks"))?.config);
  const sameCompany = previous.realmId === realmId;
  if (previous.realmId && !sameCompany) await retireCompanyLinks(previous.realmId);
  const connection: StoredConnection = {
    provider: "quickbooks",
    token: tokens.access,
    refresh: tokens.refresh,
    expiresAt: tokens.expiresAt,
    accountLabel: "QuickBooks",
    config: { realmId, itemId: sameCompany ? previous.itemId : "", itemName: sameCompany ? previous.itemName : "" },
    updatedAt: new Date().toISOString(),
  };
  await writeConnection(connection);
  const info = await companyName(realmId);
  if (info) {
    connection.accountLabel = info;
    connection.updatedAt = new Date().toISOString();
    await writeConnection(connection);
  }
}

export async function quickBooksConfig(): Promise<QuickBooksConfig | null> {
  const connection = await getIntegrations().readConnection("quickbooks");
  if (!connection?.token && !connection?.refresh) return null;
  return readQuickBooksConfig(connection.config);
}

export async function listServiceItems(): Promise<QuickBooksItem[]> {
  const config = await requireConfig();
  const body = await qbo<{ QueryResponse?: { Item?: { Id?: string; Name?: string }[] } }>(
    config.realmId,
    `/query?query=${encodeURIComponent("select Id, Name from Item where Type = 'Service' maxresults 100")}`,
  );
  return (body.QueryResponse?.Item ?? []).flatMap((item) => item.Id && item.Name ? [{ id: item.Id, name: item.Name }] : []);
}

export async function saveQuickBooksItem(itemId: string, itemName: string): Promise<void> {
  const connection = await getIntegrations().readConnection("quickbooks");
  if (!connection) throw new Error("QuickBooks is not connected.");
  const config = readQuickBooksConfig(connection.config);
  await writeConnection({
    ...connection,
    config: { ...config, itemId, itemName },
    updatedAt: new Date().toISOString(),
  });
}

export async function ensureCustomer(email: string, name: string): Promise<string> {
  const config = await requireConfig();
  const safeEmail = email.replace(/'/g, "\\'");
  const found = await qbo<{ QueryResponse?: { Customer?: { Id?: string }[] } }>(
    config.realmId,
    `/query?query=${encodeURIComponent(`select Id from Customer where PrimaryEmailAddr = '${safeEmail}'`)}`,
  );
  const existing = found.QueryResponse?.Customer?.[0]?.Id;
  if (existing) return existing;
  try {
    const created = await qbo<{ Customer?: { Id?: string } }>(config.realmId, "/customer", {
      method: "POST",
      body: JSON.stringify({ DisplayName: name.slice(0, 500), PrimaryEmailAddr: { Address: email } }),
    });
    if (!created.Customer?.Id) throw new Error("QuickBooks could not create the customer.");
    return created.Customer.Id;
  } catch (error) {
    if (!(error instanceof QuickBooksError) || error.code !== duplicateNameCode) throw error;
    const created = await qbo<{ Customer?: { Id?: string } }>(config.realmId, "/customer", {
      method: "POST",
      body: JSON.stringify({ DisplayName: `${name} (${email})`.slice(0, 500), PrimaryEmailAddr: { Address: email } }),
    });
    if (!created.Customer?.Id) throw new Error("QuickBooks could not create the customer.");
    return created.Customer.Id;
  }
}

export async function upsertDraftInvoice(input: {
  realmId: string;
  customerId: string;
  itemId: string;
  email: string;
  lines: { amount: number; description: string }[];
  invoiceId: string | null;
  syncToken: string | null;
}): Promise<{ id: string; syncToken: string }> {
  const priced = input.lines.filter((line) => line.amount > 0);
  const line = (priced.length > 0 ? priced : input.lines).map((item) => salesLine(input.itemId, item.amount, item.description));
  if (input.invoiceId && input.syncToken) {
    const updated = await qbo<{ Invoice?: { Id?: string; SyncToken?: string } }>(input.realmId, "/invoice", {
      method: "POST",
      body: JSON.stringify({
        Id: input.invoiceId,
        SyncToken: input.syncToken,
        sparse: true,
        CustomerRef: { value: input.customerId },
        BillEmail: { Address: input.email },
        Line: line,
      }),
    });
    if (!updated.Invoice?.Id || !updated.Invoice.SyncToken) throw new Error("QuickBooks could not update the draft invoice.");
    return { id: updated.Invoice.Id, syncToken: updated.Invoice.SyncToken };
  }
  const created = await qbo<{ Invoice?: { Id?: string; SyncToken?: string } }>(input.realmId, "/invoice", {
    method: "POST",
    body: JSON.stringify({
      CustomerRef: { value: input.customerId },
      BillEmail: { Address: input.email },
      Line: line,
    }),
  });
  if (!created.Invoice?.Id || !created.Invoice.SyncToken) throw new Error("QuickBooks could not create the draft invoice.");
  return { id: created.Invoice.Id, syncToken: created.Invoice.SyncToken };
}

export async function sendQuickBooksInvoice(realmId: string, invoiceId: string, email: string): Promise<void> {
  await qbo(realmId, `/invoice/${invoiceId}/send?sendTo=${encodeURIComponent(email)}`, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
  });
}

export async function readInvoiceBalance(realmId: string, invoiceId: string): Promise<{ balance: number; total: number; emailed: boolean; paymentUrl: string | null }> {
  const body = await qbo<{ Invoice?: { Balance?: number; TotalAmt?: number; EmailStatus?: string; InvoiceLink?: string } }>(realmId, `/invoice/${invoiceId}`);
  return {
    balance: body.Invoice?.Balance ?? 0,
    total: body.Invoice?.TotalAmt ?? 0,
    emailed: body.Invoice?.EmailStatus === "EmailSent",
    paymentUrl: customerPayUrl(body.Invoice?.InvoiceLink),
  };
}

function salesLine(itemId: string, amount: number, description: string) {
  return {
    Amount: amount,
    DetailType: "SalesItemLineDetail",
    Description: description,
    SalesItemLineDetail: { ItemRef: { value: itemId }, Qty: 1, UnitPrice: amount },
  };
}

type RecurringBody = { RecurringTransaction?: { Invoice?: { Id?: string; SyncToken?: string; RecurringInfo?: { Active?: boolean } } } };

export async function createRecurringInvoice(input: {
  realmId: string;
  customerId: string;
  itemId: string;
  email: string;
  name: string;
  amount: number;
  description: string;
  startDate: string;
  dayOfMonth: number;
}): Promise<string> {
  const body = await qbo<RecurringBody>(input.realmId, "/recurringtransaction", {
    method: "POST",
    body: JSON.stringify({
      Invoice: {
        CustomerRef: { value: input.customerId },
        BillEmail: { Address: input.email },
        EmailStatus: "NeedToSend",
        Line: [salesLine(input.itemId, input.amount, input.description)],
        RecurringInfo: {
          Name: input.name.slice(0, 100),
          RecurType: "Automated",
          Active: true,
          ScheduleInfo: { IntervalType: "Monthly", NumInterval: 1, DayOfMonth: input.dayOfMonth, StartDate: input.startDate },
        },
      },
    }),
  });
  const id = body.RecurringTransaction?.Invoice?.Id;
  if (!id) throw new Error("QuickBooks could not create the recurring invoice.");
  return id;
}

export async function readRecurringInvoice(realmId: string, id: string): Promise<{ active: boolean; syncToken: string } | null> {
  try {
    const body = await qbo<RecurringBody>(realmId, `/recurringtransaction/${id}`);
    const invoice = body.RecurringTransaction?.Invoice;
    if (!invoice?.SyncToken) return null;
    return { active: invoice.RecurringInfo?.Active !== false, syncToken: invoice.SyncToken };
  } catch (error) {
    if (error instanceof QuickBooksError && error.code === notFoundCode) return null;
    throw error;
  }
}

export async function deleteRecurringInvoice(realmId: string, id: string): Promise<void> {
  const current = await readRecurringInvoice(realmId, id);
  if (!current) return;
  await qbo(realmId, "/recurringtransaction?operation=delete", {
    method: "POST",
    body: JSON.stringify({ Invoice: { Id: id, SyncToken: current.syncToken } }),
  });
}

export async function createCreditMemo(input: { realmId: string; customerId: string; itemId: string; amount: number; description: string }): Promise<string> {
  const body = await qbo<{ CreditMemo?: { Id?: string } }>(input.realmId, "/creditmemo", {
    method: "POST",
    body: JSON.stringify({ CustomerRef: { value: input.customerId }, Line: [salesLine(input.itemId, input.amount, input.description)] }),
  });
  if (!body.CreditMemo?.Id) throw new Error("QuickBooks could not create the credit memo.");
  return body.CreditMemo.Id;
}

export async function readCreditMemo(realmId: string, id: string): Promise<{ remaining: number; total: number; syncToken: string; customerId: string } | null> {
  try {
    const body = await qbo<{ CreditMemo?: { RemainingCredit?: number; TotalAmt?: number; SyncToken?: string; CustomerRef?: { value?: string } } }>(realmId, `/creditmemo/${id}`);
    const memo = body.CreditMemo;
    if (!memo?.SyncToken) return null;
    return { remaining: memo.RemainingCredit ?? 0, total: memo.TotalAmt ?? 0, syncToken: memo.SyncToken, customerId: memo.CustomerRef?.value ?? "" };
  } catch (error) {
    if (error instanceof QuickBooksError && error.code === notFoundCode) return null;
    throw error;
  }
}

export async function deleteCreditMemo(realmId: string, id: string, syncToken: string): Promise<void> {
  await qbo(realmId, "/creditmemo?operation=delete", {
    method: "POST",
    body: JSON.stringify({ Id: id, SyncToken: syncToken }),
  });
}

export async function applyCreditMemo(input: { realmId: string; customerId: string; invoiceId: string; creditMemoId: string; amount: number }): Promise<void> {
  await qbo(input.realmId, "/payment", {
    method: "POST",
    body: JSON.stringify({
      CustomerRef: { value: input.customerId },
      TotalAmt: 0,
      Line: [
        { Amount: input.amount, LinkedTxn: [{ TxnId: input.invoiceId, TxnType: "Invoice" }] },
        { Amount: input.amount, LinkedTxn: [{ TxnId: input.creditMemoId, TxnType: "CreditMemo" }] },
      ],
    }),
  });
}

async function requireConfig(): Promise<QuickBooksConfig> {
  const config = await quickBooksConfig();
  if (!config?.realmId) throw new Error("QuickBooks is not connected.");
  return config;
}

async function companyName(realmId: string): Promise<string | null> {
  const body = await qbo<{ CompanyInfo?: { CompanyName?: string } }>(realmId, `/companyinfo/${realmId}`);
  return body.CompanyInfo?.CompanyName ?? null;
}

async function qbo<T>(realmId: string, path: string, init?: RequestInit): Promise<T> {
  const session = await currentAccess("quickbooks", refreshQuickBooks);
  const host = quickBooksEnvironment() === "production" ? "https://quickbooks.api.intuit.com" : "https://sandbox-quickbooks.api.intuit.com";
  const response = await providerFetch(`${host}/v3/company/${realmId}${path}${path.includes("?") ? "&" : "?"}minorversion=75`, {
    ...init,
    headers: {
      Authorization: `Bearer ${session.access}`,
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const body = readJson(await response.text()) as T & { Fault?: { Error?: { Message?: string; code?: string }[] } };
  if (!response.ok) {
    const fault = body.Fault?.Error?.[0];
    throw new QuickBooksError(fault?.Message || `QuickBooks could not complete the request (${response.status}).`, fault?.code ?? "");
  }
  return body;
}

const duplicateNameCode = "6240";
const notFoundCode = "610";

export class QuickBooksError extends Error {
  constructor(message: string, readonly code: string) {
    super(message);
  }
}

function readJson(text: string): Record<string, unknown> {
  if (!text) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

async function refreshQuickBooks(refreshToken: string): Promise<{ access: string; refresh: string; expiresAt: string }> {
  return intuitToken({ grant_type: "refresh_token", refresh_token: refreshToken });
}

export async function revokeQuickBooks(token: string): Promise<void> {
  if (!token) return;
  const id = process.env.INTUIT_CLIENT_ID ?? "";
  const secret = process.env.INTUIT_CLIENT_SECRET ?? "";
  await providerFetch("https://developer.api.intuit.com/v2/oauth2/tokens/revoke", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ token }),
  });
}

async function intuitToken(fields: Record<string, string>): Promise<{ access: string; refresh: string; expiresAt: string }> {
  const id = process.env.INTUIT_CLIENT_ID ?? "";
  const secret = process.env.INTUIT_CLIENT_SECRET ?? "";
  const response = await providerFetch("https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams(fields),
  });
  const body = readJson(await response.text()) as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown; error?: unknown; error_description?: unknown };
  if (!response.ok && !body.error_description && !body.error) body.error_description = `Intuit could not issue a token (${response.status}).`;
  return tokenPair(body, fields.refresh_token ?? null);
}
