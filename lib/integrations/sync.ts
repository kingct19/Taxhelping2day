import { readGoogleConfig } from "@/lib/integrations/config";
import { createDriveFolder, findDriveFolder, googleRoot, uploadDriveFile } from "@/lib/integrations/google";
import {
  createMondayItem,
  findMondayItem,
  mondayConfig,
  updateMondayItem,
} from "@/lib/integrations/monday";
import { ensureCustomer, quickBooksConfig } from "@/lib/integrations/quickbooks";
import { forCompany } from "@/lib/integrations/quickbooks-links";
import { getIntegrations, type Provider } from "@/lib/integrations/repository";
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
import { stripeConfig } from "@/lib/integrations/stripe-connect";
import { ensureStripeCustomer } from "@/lib/integrations/stripe-invoicing";
import { signatureDownloadName } from "@/lib/return-documents";
import { requestThreads } from "@/lib/request-thread";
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
    const [monday, drive, books, stripe] = await Promise.all([mondayConfig(), googleRoot(), quickBooksConfig(), stripeConfig()]);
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
        const existing = forCompany(await repo.findLink("quickbooks", "customer", profileId), books.realmId);
        if (existing) return;
        const customerId = await ensureCustomer(profile.email, name);
        await repo.saveLink({ provider: "quickbooks", purpose: "customer", profileId, returnId: null, subjectId: profileId, externalId: customerId, meta: { realmId: books.realmId } });
      }) : Promise.resolve(),
      stripe ? attempt({ provider: "stripe", action: "customer", profileId, returnId: null, subjectId: profileId }, async () => {
        await ensureStripeCustomer(stripe.accountId, { id: profile.id, email: profile.email, name: profile.name });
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
    const item = await store.getReturn(returnId);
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

export async function integrationAlerts(profileId: string, returnId: string): Promise<PushAlert[]> {
  const pushes = await getIntegrations().listPushes();
  return pushes
    .filter((push) => push.status === "failed" && (push.returnId === returnId || (push.profileId === profileId && !push.returnId)))
    .map((push) => ({ provider: push.provider, action: push.action, subjectId: push.subjectId, error: push.error }));
}

async function ensureYearFolder(profileId: string, returnId: string, taxYear: number | null): Promise<string | null> {
  const root = await googleRoot();
  if (!root?.rootFolderId) return null;
  await syncClient(profileId);
  const repo = getIntegrations();
  const existing = await repo.findLink("google", "year-folder", returnId);
  if (existing) return existing.externalId;
  const clientFolder = await repo.findLink("google", "client-folder", profileId);
  const item = taxYear == null ? await getStore().getReturn(returnId) : null;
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

export async function attempt(target: { provider: Provider; action: string; profileId: string | null; returnId: string | null; subjectId: string }, work: () => Promise<void>): Promise<void> {
  try {
    await work();
    await getIntegrations().savePush({ ...target, status: "sent", error: "" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The update failed.";
    await getIntegrations().savePush({ ...target, status: "failed", error: message }).catch((saveError) => console.error(saveError));
  }
}

