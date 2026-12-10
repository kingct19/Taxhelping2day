import { readGoogleConfig } from "@/lib/integrations/config";
import { createDriveFolder, findDriveFolder, googleRoot, uploadDriveFile } from "@/lib/integrations/google";
import {
  createMondayItem,
  findMondayItem,
  mondayConfig,
  updateMondayItem,
} from "@/lib/integrations/monday";
import {
  ensureCustomer,
  customerPayUrl,
  quickBooksConfig,
  quickBooksInvoiceHref,
  readInvoiceBalance,
  sendQuickBooksInvoice,
  upsertDraftInvoice,
} from "@/lib/integrations/quickbooks";
import { getIntegrations, type IntegrationLink, type Provider } from "@/lib/integrations/repository";
import {
  boardName,
  dataFolderKind,
  dollarsFromCents,
  federalSignedDollars,
  finalBoardStatus,
  folderName,
  infoNeededLabel,
  mondayColumnValues,
} from "@/lib/integrations/rules";
import { signatureDownloadName } from "@/lib/return-documents";
import { requestThreads } from "@/lib/request-thread";
import { billedKeys, mergeQuoteLines, quoteApprovalBlock, quoteLines, quoteTotal } from "@/lib/fee-schedule";
import { clientIntake } from "@/lib/client-intake";
import { getStore } from "@/lib/store";

export type PushAlert = {
  provider: Provider;
  action: string;
  subjectId: string;
  error: string;
};

export async function syncClient(profileId: string): Promise<void> {
  try {
    const profile = await getStore().getProfile(profileId);
    if (!profile || profile.role !== "client") return;
    const name = boardName(profile.name || profile.email);
    const [monday, drive, books] = await Promise.all([mondayConfig(), googleRoot(), quickBooksConfig()]);
    await Promise.all([
      monday?.boardId ? attempt({ provider: "monday", action: "client", profileId, returnId: null, subjectId: profileId }, async () => {
        const config = monday;
        const repo = getIntegrations();
        const existing = await repo.findLink("monday", "item", profileId);
        if (existing) return;
        const found = await findMondayItem(config.boardId, name);
        const itemId = found ?? await createMondayItem(config.boardId, name, {});
        await repo.saveLink({ provider: "monday", purpose: "item", profileId, returnId: null, subjectId: profileId, externalId: itemId, meta: {} });
      }) : Promise.resolve(),
      drive?.rootFolderId ? attempt({ provider: "google", action: "client", profileId, returnId: null, subjectId: profileId }, async () => {
        const root = drive;
        const repo = getIntegrations();
        let clientFolder = await repo.findLink("google", "client-folder", profileId);
        if (!clientFolder) {
          const label = folderName(profile.name || profile.email);
          const found = await findDriveFolder(root.rootFolderId, label);
          const created = found ?? await createDriveFolder(root.rootFolderId, label);
          clientFolder = { provider: "google", purpose: "client-folder", profileId, returnId: null, subjectId: profileId, externalId: created.id, meta: {} };
          await repo.saveLink(clientFolder);
        }
        const dataFolder = await repo.findLink("google", "data-folder", profileId);
        if (!dataFolder) {
          const created = await createDriveFolder(clientFolder.externalId, "1-Data");
          await repo.saveLink({ provider: "google", purpose: "data-folder", profileId, returnId: null, subjectId: profileId, externalId: created.id, meta: {} });
        }
      }) : Promise.resolve(),
      books?.realmId && profile.email ? attempt({ provider: "quickbooks", action: "customer", profileId, returnId: null, subjectId: profileId }, async () => {
        const repo = getIntegrations();
        const existing = await repo.findLink("quickbooks", "customer", profileId);
        if (existing) return;
        const customerId = await ensureCustomer(profile.email, name);
        await repo.saveLink({ provider: "quickbooks", purpose: "customer", profileId, returnId: null, subjectId: profileId, externalId: customerId, meta: {} });
      }) : Promise.resolve(),
    ]);
  } catch (error) {
    console.error(error);
  }
}

export async function syncDocument(documentId: string): Promise<void> {
  try {
    const file = await getStore().readDocument(documentId);
    if (!file) return;
    const found = { profileId: file.record.profileId, returnId: file.record.returnId, kind: file.record.kind, filename: file.record.filename, contentType: file.record.contentType, bytes: file.bytes };
    await uploadToDrive({
      profileId: found.profileId,
      returnId: found.returnId,
      subjectId: documentId,
      purpose: "file",
      kind: found.kind,
      filename: found.filename,
      contentType: found.contentType,
      bytes: found.bytes,
    });
    if (found.returnId) await syncReturn(found.returnId);
  } catch (error) {
    console.error(error);
  }
}

export async function syncSignature(signatureId: string): Promise<void> {
  try {
    const file = await getStore().readSignature(signatureId);
    if (!file) return;
    const filename = signatureDownloadName(file.record.kind);
    await uploadToDrive({
      profileId: file.record.profileId,
      returnId: null,
      subjectId: signatureId,
      purpose: "signature",
      kind: "photo_id",
      filename,
      contentType: "application/pdf",
      bytes: file.bytes,
    });
  } catch (error) {
    console.error(error);
  }
}

export async function syncReturn(returnId: string): Promise<void> {
  try {
    const store = getStore();
    const item = (await store.listTeamReturns()).find((row) => row.id === returnId);
    if (!item) return;
    const [profile, filings, messages, preparer] = await Promise.all([
      store.getProfile(item.profileId),
      store.listFilings(returnId),
      store.listMessages(item.profileId),
      item.owner ? store.getProfile(item.owner) : Promise.resolve(null),
    ]);
    if (!profile) return;
    await ensureYearFolder(item.profileId, returnId, item.taxYear);
    const threads = requestThreads(messages.filter((row) => row.returnId === returnId));
    const config = await mondayConfig();
    if (!config?.boardId) return;
    await attempt({ provider: "monday", action: "return", profileId: item.profileId, returnId, subjectId: returnId }, async () => {
      const repo = getIntegrations();
      let link = await repo.findLink("monday", "item", item.profileId);
      const values = mondayColumnValues({
        columns: config.columns,
        name: boardName(profile.name || profile.email),
        preparer: preparer?.name || preparer?.email || null,
        finalStatus: finalBoardStatus({ stage: item.stage, preparerAssigned: Boolean(item.owner), filings }),
        infoNeeded: infoNeededLabel(threads.map((thread) => ({ block: thread.root.requestBlock ?? thread.latest.requestBlock ?? null, state: thread.latest.requestState ?? null }))),
        agi: item.desk.agiCents == null ? null : dollarsFromCents(item.desk.agiCents),
        federal: item.desk.federalDirection && item.desk.federalCents != null ? federalSignedDollars(item.desk.federalDirection, item.desk.federalCents) : null,
      });
      if (!link) {
        const label = boardName(profile.name || profile.email);
        const found = await findMondayItem(config.boardId, label);
        const itemId = found ?? await createMondayItem(config.boardId, label, values);
        link = { provider: "monday", purpose: "item", profileId: item.profileId, returnId, subjectId: item.profileId, externalId: itemId, meta: {} };
        await repo.saveLink(link);
        return;
      }
      if (Object.keys(values).length === 0) return;
      await updateMondayItem(config.boardId, link.externalId, values);
    });
  } catch (error) {
    console.error(error);
  }
}

function quickBooksLines(invoice: { amountCents: number; lines: { label: string; amountCents: number; needsPrice: boolean }[] }, fallback: string) {
  const priced = invoice.lines.filter((line) => !line.needsPrice && line.amountCents > 0);
  if (priced.length === 0) return [{ amount: dollarsFromCents(invoice.amountCents), description: fallback }];
  return priced.map((line) => ({ amount: dollarsFromCents(line.amountCents), description: line.label }));
}

export async function syncInvoiceDraft(returnId: string): Promise<void> {
  try {
    const store = getStore();
    const item = (await store.listTeamReturns()).find((row) => row.id === returnId);
    const invoices = await store.listInvoices(returnId);
    const invoice = invoices.find((row) => row.status === "draft") ?? invoices.find((row) => row.status === "sent");
    const profile = item ? await store.getProfile(item.profileId) : null;
    if (!item || !invoice || !profile || invoice.status === "waived") return;
    const config = await quickBooksConfig();
    if (!config?.realmId) return;
    const subjectId = invoices.some((row) => row.id !== invoice.id && row.status !== "draft") ? invoice.id : returnId;
    await attempt({ provider: "quickbooks", action: "invoice-draft", profileId: item.profileId, returnId, subjectId }, async () => {
      if (!config.itemId) throw new Error("Choose the QuickBooks service item in Settings.");
      await syncClient(item.profileId);
      const repo = getIntegrations();
      const customer = await repo.findLink("quickbooks", "customer", item.profileId);
      if (!customer) throw new Error("QuickBooks has no customer for this client yet.");
      const existing = await repo.findLink("quickbooks", "invoice", subjectId);
      const saved = await upsertDraftInvoice({
        realmId: config.realmId,
        customerId: customer.externalId,
        itemId: config.itemId,
        email: profile.email,
        lines: quickBooksLines(invoice, `${item.taxYear} ${item.entity}`),
        invoiceId: existing?.externalId ?? null,
        syncToken: typeof existing?.meta.syncToken === "string" ? existing.meta.syncToken : null,
      });
      const previousUrl = customerPayUrl(existing?.meta.paymentUrl);
      await repo.saveLink({
        provider: "quickbooks",
        purpose: "invoice",
        profileId: item.profileId,
        returnId,
        subjectId,
        externalId: saved.id,
        meta: { syncToken: saved.syncToken, portalInvoiceId: invoice.id, ...(previousUrl ? { paymentUrl: previousUrl } : {}) },
      });
    });
  } catch (error) {
    console.error(error);
  }
}

export async function deliverQuickBooksInvoice(returnId: string): Promise<void> {
  const store = getStore();
  const item = (await store.listTeamReturns()).find((row) => row.id === returnId);
  const invoices = await store.listInvoices(returnId);
  const invoice = invoices.find((row) => row.status === "draft") ?? invoices.find((row) => row.status !== "waived" && row.status !== "paid");
  const profile = item ? await store.getProfile(item.profileId) : null;
  if (!item || !invoice || !profile) throw new Error("Return not found.");
  if (invoice.status === "waived") throw new Error("A waived fee is not sent to QuickBooks.");
  const letterSigned = (await store.listSignatures(item.profileId)).some((signature) => signature.kind === "engagement");
  if (invoice.lines.length > 0) {
    const block = quoteApprovalBlock(invoice.lines, item.desk.letterServices, letterSigned);
    if (block) throw new Error(block);
  } else if (!letterSigned) {
    throw new Error("The engagement letter has to be signed before this invoice is sent.");
  }
  const config = await quickBooksConfig();
  if (!config?.realmId) throw new Error("QuickBooks is not connected.");
  await syncInvoiceDraft(returnId);
  const subjectId = invoices.some((row) => row.id !== invoice.id && row.status !== "draft") ? invoice.id : returnId;
  const link = await getIntegrations().findLink("quickbooks", "invoice", subjectId);
  if (!link) throw new Error("QuickBooks does not have a draft invoice yet.");
  try {
    await sendQuickBooksInvoice(config.realmId, link.externalId, profile.email);
    await rememberInvoicePaymentUrl(returnId);
    await store.saveInvoice({ id: invoice.id, returnId, amountCents: invoice.amountCents, status: "sent", instructions: invoice.instructions, lines: invoice.lines });
    await getIntegrations().savePush({ provider: "quickbooks", action: "invoice-send", profileId: item.profileId, returnId, subjectId, status: "sent", error: "" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "QuickBooks could not send the invoice.";
    await getIntegrations().savePush({ provider: "quickbooks", action: "invoice-send", profileId: item.profileId, returnId, subjectId, status: "failed", error: message });
    throw new Error(message);
  }
}

export async function refreshQuickBooksInvoice(returnId: string): Promise<void> {
  try {
    const config = await quickBooksConfig();
    if (!config?.realmId) return;
    const links = (await getIntegrations().listLinks("quickbooks", "invoice")).filter((row) => row.returnId === returnId);
    const invoices = await getStore().listInvoices(returnId);
    for (const link of links) {
      const invoice = invoices.find((row) => row.id === link.meta.portalInvoiceId) ?? invoices.find((row) => link.subjectId === returnId);
      if (!invoice || invoice.status === "waived" || invoice.status === "paid") continue;
      const balance = await readInvoiceBalance(config.realmId, link.externalId);
      if (balance.paymentUrl) await saveInvoicePaymentUrl(link, balance.paymentUrl);
      if (balance.emailed && balance.balance === 0) {
        await getStore().saveInvoice({ id: invoice.id, returnId, amountCents: invoice.amountCents, status: "paid", instructions: invoice.instructions, lines: invoice.lines });
      }
    }
  } catch (error) {
    console.error(error);
  }
}

export async function refreshSentInvoices(): Promise<void> {
  const links = await getIntegrations().listLinks("quickbooks", "invoice");
  for (const link of links) {
    if (link.returnId) await refreshQuickBooksInvoice(link.returnId);
  }
}

export async function quickBooksConnected(): Promise<boolean> {
  const config = await quickBooksConfig();
  return Boolean(config?.realmId);
}

export async function invoicePaymentUrls(returnIds: string[]): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  for (const returnId of returnIds) {
    const url = await rememberInvoicePaymentUrl(returnId);
    if (url) urls.set(returnId, url);
  }
  return urls;
}

async function rememberInvoicePaymentUrl(returnId: string): Promise<string | null> {
  const links = (await getIntegrations().listLinks("quickbooks", "invoice")).filter((link) => link.returnId === returnId);
  const link = links.find((item) => typeof item.meta.portalInvoiceId === "string") ?? links[0];
  if (!link) return null;
  const cached = customerPayUrl(link.meta.paymentUrl);
  if (cached) return cached;
  const config = await quickBooksConfig();
  if (!config?.realmId) return null;
  try {
    const balance = await readInvoiceBalance(config.realmId, link.externalId);
    if (!balance.paymentUrl) return null;
    await saveInvoicePaymentUrl(link, balance.paymentUrl);
    return balance.paymentUrl;
  } catch (error) {
    console.error(error);
    return null;
  }
}

async function saveInvoicePaymentUrl(link: IntegrationLink, paymentUrl: string): Promise<void> {
  if (link.meta.paymentUrl === paymentUrl) return;
  await getIntegrations().saveLink({ ...link, provider: "quickbooks", meta: { ...link.meta, paymentUrl } });
}

export async function quickBooksInvoiceUrl(returnId: string): Promise<string | null> {
  const config = await quickBooksConfig();
  if (!config?.realmId) return null;
  const link = await getIntegrations().findLink("quickbooks", "invoice", returnId);
  if (!link) return null;
  return quickBooksInvoiceHref(link.externalId, config.realmId);
}

export async function integrationAlerts(profileId: string, returnId: string): Promise<PushAlert[]> {
  const pushes = await getIntegrations().listPushes();
  return pushes
    .filter((push) => push.status === "failed" && (push.returnId === returnId || (push.profileId === profileId && !push.returnId)))
    .map((push) => ({ provider: push.provider, action: push.action, subjectId: push.subjectId, error: push.error }));
}

export async function retryAlerts(profileId: string, returnId: string, sendInvoice: boolean): Promise<void> {
  const alerts = await integrationAlerts(profileId, returnId);
  for (const alert of alerts) {
    if (alert.action === "invoice-send") {
      if (sendInvoice) await deliverQuickBooksInvoice(returnId);
      continue;
    }
    if (alert.action === "file" || alert.action === "signature") {
      if (alert.action === "file") await syncDocument(alert.subjectId);
      else await syncSignature(alert.subjectId);
      continue;
    }
    if (alert.action === "invoice-draft") {
      await syncInvoiceDraft(returnId);
      continue;
    }
    if (alert.provider === "monday" || alert.action === "return") await syncReturn(returnId);
    if (alert.action === "client" || alert.action === "customer") await syncClient(profileId);
  }
}

async function ensureYearFolder(profileId: string, returnId: string, taxYear: number | null): Promise<string | null> {
  const root = await googleRoot();
  if (!root?.rootFolderId) return null;
  await syncClient(profileId);
  const repo = getIntegrations();
  const existing = await repo.findLink("google", "year-folder", returnId);
  if (existing) return existing.externalId;
  const clientFolder = await repo.findLink("google", "client-folder", profileId);
  const item = taxYear == null ? (await getStore().listTeamReturns()).find((row) => row.id === returnId) : null;
  const year = taxYear ?? item?.taxYear ?? null;
  if (!clientFolder || year == null) return null;
  const label = String(year);
  const found = await findDriveFolder(clientFolder.externalId, label);
  const created = found ?? await createDriveFolder(clientFolder.externalId, label);
  await repo.saveLink({
    provider: "google",
    purpose: "year-folder",
    profileId,
    returnId,
    subjectId: returnId,
    externalId: created.id,
    meta: {},
  });
  return created.id;
}

export async function draftEngagementInvoice(returnId: string): Promise<void> {
  try {
    const store = getStore();
    const item = (await store.listTeamReturns()).find((row) => row.id === returnId);
    if (!item) return;
    const profile = await store.getProfile(item.profileId);
    if (!profile) return;
    const catalog = await store.getFilingCatalog();
    const calculated = quoteLines(catalog.rates, {
      services: item.services,
      taxpayerType: item.taxpayerType,
      intake: item.desk.dataForm ?? clientIntake(profile),
      bookkeepingMonths: item.desk.serviceChoices.bookkeepingMonths,
      payrollForms: item.desk.serviceChoices.payrollForms,
    });
    const invoices = await store.listInvoices(returnId);
    const locked = invoices.filter((row) => row.status !== "draft");
    const covered = new Set(locked.flatMap((row) => billedKeys(row.lines, item.services)));
    const fresh = calculated.filter((line) => !covered.has(line.key));
    const draft = invoices.find((row) => row.status === "draft");
    if (draft) {
      const lines = mergeQuoteLines(fresh, draft.lines);
      await store.saveInvoice({
        id: draft.id,
        returnId,
        amountCents: quoteTotal(lines),
        status: "draft",
        instructions: draft.instructions,
        lines,
      });
    } else if (fresh.length > 0) {
      await store.saveInvoice({
        returnId,
        amountCents: quoteTotal(fresh),
        status: "draft",
        instructions: "Draft estimate from the price list. Approve it before the client is asked to pay.",
        lines: fresh,
        create: true,
      });
    } else {
      return;
    }
    await syncInvoiceDraft(returnId);
  } catch (error) {
    console.error(error);
  }
}

async function uploadToDrive(input: {
  profileId: string;
  returnId: string | null;
  subjectId: string;
  purpose: string;
  kind: string;
  filename: string;
  contentType: string;
  bytes: Buffer;
}): Promise<void> {
  const root = await googleRoot();
  if (!root?.rootFolderId) return;
  await syncClient(input.profileId);
  await attempt({ provider: "google", action: input.purpose, profileId: input.profileId, returnId: input.returnId, subjectId: input.subjectId }, async () => {
    const repo = getIntegrations();
    const existing = await repo.findLink("google", input.purpose, input.subjectId);
    if (existing) return;
    const connection = await repo.readConnection("google");
    const google = readGoogleConfig(connection?.config);
    if (!google.rootFolderId) return;
    const slot = dataFolderKind(input.kind, input.returnId);
    let parentId: string | null = null;
    if (slot === "data") {
      parentId = (await repo.findLink("google", "data-folder", input.profileId))?.externalId ?? null;
    } else if (input.returnId) {
      parentId = await ensureYearFolder(input.profileId, input.returnId, null);
    }
    if (!parentId) throw new Error("Google Drive has no folder for this file.");
    const fileId = await uploadDriveFile(parentId, input.filename.replace(/[\\/]/g, " ").slice(0, 180), input.contentType || "application/octet-stream", input.bytes);
    await repo.saveLink({ provider: "google", purpose: input.purpose, profileId: input.profileId, returnId: input.returnId, subjectId: input.subjectId, externalId: fileId, meta: {} });
  });
}

async function attempt(target: { provider: Provider; action: string; profileId: string; returnId: string | null; subjectId: string }, work: () => Promise<void>): Promise<void> {
  try {
    await work();
    await getIntegrations().savePush({ ...target, status: "sent", error: "" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The update failed.";
    await getIntegrations().savePush({ ...target, status: "failed", error: message }).catch((saveError) => console.error(saveError));
  }
}

