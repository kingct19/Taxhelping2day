import { mkdir, readFile, rename, writeFile } from "fs/promises";
import path from "path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { decryptText, encryptText } from "@/lib/crypto";
import { isBookkeepingTier } from "@/lib/fee-schedule";
import { isSubscriptionStatus, type ClientSubscription } from "@/lib/subscriptions";

export const providers = ["google", "monday", "quickbooks", "resend", "stripe"] as const;
export type Provider = (typeof providers)[number];

export function isProvider(value: string): value is Provider {
  return providers.some((item) => item === value);
}

export type StoredConnection = {
  provider: Provider;
  token: string | null;
  refresh: string | null;
  expiresAt: string | null;
  accountLabel: string;
  config: Record<string, unknown>;
  updatedAt: string;
};

export type IntegrationLink = {
  provider: Provider;
  purpose: string;
  profileId: string | null;
  returnId: string | null;
  subjectId: string;
  externalId: string;
  meta: Record<string, unknown>;
};

export type PushStatus = "pending" | "sent" | "failed";

export type IntegrationPush = {
  provider: Provider;
  action: string;
  profileId: string | null;
  returnId: string | null;
  subjectId: string;
  status: PushStatus;
  error: string;
  updatedAt: string;
};

export type IntegrationsRepository = {
  listConnections(): Promise<StoredConnection[]>;
  readConnection(provider: Provider): Promise<StoredConnection | null>;
  writeConnection(row: StoredConnection): Promise<void>;
  deleteConnection(provider: Provider): Promise<void>;
  putState(state: string, provider: Provider, payload?: string): Promise<void>;
  takeState(state: string): Promise<{ provider: Provider; payload: string } | null>;
  findLink(provider: Provider, purpose: string, subjectId: string): Promise<IntegrationLink | null>;
  saveLink(link: IntegrationLink): Promise<void>;
  listLinks(provider: Provider, purpose?: string): Promise<IntegrationLink[]>;
  savePush(push: Omit<IntegrationPush, "updatedAt">): Promise<void>;
  listPushes(): Promise<IntegrationPush[]>;
  hasEvent(id: string): Promise<boolean>;
  recordEvent(event: { id: string; type: string; account: string }): Promise<void>;
  claimEvent(event: { id: string; type: string; account: string }): Promise<boolean>;
  releaseEvent(id: string): Promise<void>;
  swapConnection(row: StoredConnection, expectedUpdatedAt: string): Promise<boolean>;
  pruneExpired(now: Date): Promise<void>;
  readSubscription(profileId: string): Promise<ClientSubscription | null>;
  findSubscription(provider: ClientSubscription["provider"], externalId: string): Promise<ClientSubscription | null>;
  saveSubscription(row: ClientSubscription): Promise<void>;
  listSubscriptions(): Promise<ClientSubscription[]>;
};

type StoredEvent = { id: string; type: string; account: string; receivedAt: string };
const keptEvents = 2000;
const eventWindow = 90 * 24 * 60 * 60 * 1000;

type SecretRow = {
  provider: Provider;
  tokenEncrypted: string | null;
  refreshEncrypted: string | null;
  expiresAt: string | null;
  accountLabel: string;
  config: Record<string, unknown>;
  updatedAt: string;
};

type FileState = { state: string; provider: Provider; payload: string; createdAt: string };

type FileDb = {
  connections: SecretRow[];
  links: IntegrationLink[];
  pushes: IntegrationPush[];
  states: FileState[];
  events: StoredEvent[];
  subscriptions: ClientSubscription[];
};

const dataDir = path.join(process.cwd(), "data");
const dbPath = path.join(dataDir, "integrations.json");
const stateWindow = 15 * 60 * 1000;

function emptyFile(): FileDb {
  return { connections: [], links: [], pushes: [], states: [], events: [], subscriptions: [] };
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function asProvider(value: unknown): Provider | null {
  return typeof value === "string" && isProvider(value) ? value : null;
}

function plainConnection(row: SecretRow): StoredConnection {
  return {
    provider: row.provider,
    token: row.tokenEncrypted ? decryptText(row.tokenEncrypted) : null,
    refresh: row.refreshEncrypted ? decryptText(row.refreshEncrypted) : null,
    expiresAt: row.expiresAt,
    accountLabel: row.accountLabel,
    config: row.config,
    updatedAt: row.updatedAt,
  };
}

function secretConnection(row: StoredConnection): SecretRow {
  return {
    provider: row.provider,
    tokenEncrypted: row.token ? encryptText(row.token) : null,
    refreshEncrypted: row.refresh ? encryptText(row.refresh) : null,
    expiresAt: row.expiresAt,
    accountLabel: row.accountLabel.slice(0, 200),
    config: row.config,
    updatedAt: row.updatedAt,
  };
}

export function createMemoryRepository(seed?: FileDb): IntegrationsRepository {
  const db: FileDb = seed ?? emptyFile();
  return repositoryFor({
    async read() {
      return db;
    },
    async write(next) {
      db.connections = next.connections;
      db.links = next.links;
      db.pushes = next.pushes;
      db.states = next.states;
      db.events = next.events;
      db.subscriptions = next.subscriptions;
    },
    encrypt: false,
  });
}

function repositoryFor(io: {
  read(): Promise<FileDb>;
  write(next: FileDb): Promise<void>;
  encrypt: boolean;
}): IntegrationsRepository {
  async function update(change: (db: FileDb) => void): Promise<void> {
    const db = await io.read();
    change(db);
    await io.write(db);
  }

  return {
    async listConnections() {
      const db = await io.read();
      return db.connections.map((row) => (io.encrypt ? plainConnection(row) : storedFromSecret(row)));
    },
    async readConnection(provider) {
      const rows = await this.listConnections();
      return rows.find((row) => row.provider === provider) ?? null;
    },
    async writeConnection(row) {
      await update((db) => {
        const secret = io.encrypt ? secretConnection(row) : secretFromStored(row);
        const index = db.connections.findIndex((item) => item.provider === row.provider);
        if (index >= 0) db.connections[index] = secret;
        else db.connections.push(secret);
      });
    },
    async deleteConnection(provider) {
      await update((db) => {
        db.connections = db.connections.filter((row) => row.provider !== provider);
      });
    },
    async putState(state, provider, payload = "") {
      await update((db) => {
        const now = Date.now();
        db.states = db.states.filter((item) => now - Date.parse(item.createdAt) < stateWindow);
        db.states.push({ state, provider, payload, createdAt: new Date().toISOString() });
      });
    },
    async takeState(state) {
      let found: { provider: Provider; payload: string } | null = null;
      await update((db) => {
        const now = Date.now();
        const match = db.states.find((item) => item.state === state && now - Date.parse(item.createdAt) < stateWindow);
        found = match ? { provider: match.provider, payload: match.payload } : null;
        db.states = db.states.filter((item) => item.state !== state);
      });
      return found;
    },
    async findLink(provider, purpose, subjectId) {
      const db = await io.read();
      return db.links.find((link) => link.provider === provider && link.purpose === purpose && link.subjectId === subjectId) ?? null;
    },
    async saveLink(link) {
      await update((db) => {
        const index = db.links.findIndex((item) => item.provider === link.provider && item.purpose === link.purpose && item.subjectId === link.subjectId);
        if (index >= 0) db.links[index] = link;
        else db.links.push(link);
      });
    },
    async listLinks(provider, purpose) {
      const db = await io.read();
      return db.links.filter((link) => link.provider === provider && (!purpose || link.purpose === purpose));
    },
    async savePush(push) {
      const row: IntegrationPush = { ...push, error: push.error.slice(0, 500), updatedAt: new Date().toISOString() };
      await update((db) => {
        const index = db.pushes.findIndex((item) => item.provider === row.provider && item.action === row.action && item.subjectId === row.subjectId);
        if (index >= 0) db.pushes[index] = row;
        else db.pushes.push(row);
      });
    },
    async listPushes() {
      const db = await io.read();
      return db.pushes;
    },
    async hasEvent(id) {
      const db = await io.read();
      return db.events.some((event) => event.id === id);
    },
    async recordEvent(event) {
      await update((db) => {
        if (db.events.some((item) => item.id === event.id)) return;
        db.events = [...db.events, { ...event, receivedAt: new Date().toISOString() }].slice(-keptEvents);
      });
    },
    async claimEvent(event) {
      let claimed = false;
      await update((db) => {
        if (db.events.some((item) => item.id === event.id)) return;
        db.events = [...db.events, { ...event, receivedAt: new Date().toISOString() }].slice(-keptEvents);
        claimed = true;
      });
      return claimed;
    },
    async releaseEvent(id) {
      await update((db) => {
        db.events = db.events.filter((item) => item.id !== id);
      });
    },
    async swapConnection(row, expectedUpdatedAt) {
      let swapped = false;
      await update((db) => {
        const index = db.connections.findIndex((item) => item.provider === row.provider);
        if (index < 0 || db.connections[index].updatedAt !== expectedUpdatedAt) return;
        db.connections[index] = io.encrypt ? secretConnection(row) : secretFromStored(row);
        swapped = true;
      });
      return swapped;
    },
    async pruneExpired(now) {
      await update((db) => {
        db.states = db.states.filter((item) => now.getTime() - Date.parse(item.createdAt) < stateWindow);
        db.events = db.events.filter((item) => now.getTime() - Date.parse(item.receivedAt) < eventWindow);
      });
    },
    async readSubscription(profileId) {
      const db = await io.read();
      return db.subscriptions.find((row) => row.profileId === profileId) ?? null;
    },
    async findSubscription(provider, externalId) {
      const db = await io.read();
      return db.subscriptions.find((row) => row.provider === provider && row.externalId === externalId) ?? null;
    },
    async saveSubscription(row) {
      await update((db) => {
        db.subscriptions = [...db.subscriptions.filter((item) => item.profileId !== row.profileId), row];
      });
    },
    async listSubscriptions() {
      const db = await io.read();
      return db.subscriptions;
    },
  };
}

function storedFromSecret(row: SecretRow): StoredConnection {
  return {
    provider: row.provider,
    token: row.tokenEncrypted,
    refresh: row.refreshEncrypted,
    expiresAt: row.expiresAt,
    accountLabel: row.accountLabel,
    config: row.config,
    updatedAt: row.updatedAt,
  };
}

function secretFromStored(row: StoredConnection): SecretRow {
  return {
    provider: row.provider,
    tokenEncrypted: row.token,
    refreshEncrypted: row.refresh,
    expiresAt: row.expiresAt,
    accountLabel: row.accountLabel,
    config: row.config,
    updatedAt: row.updatedAt,
  };
}

let fileChain: Promise<unknown> = Promise.resolve();

function fileRepository(): IntegrationsRepository {
  async function read(): Promise<FileDb> {
    try {
      const raw = await readFile(dbPath, "utf8");
      return parseFile(raw);
    } catch {
      return emptyFile();
    }
  }
  async function write(next: FileDb): Promise<void> {
    await mkdir(dataDir, { recursive: true });
    const temp = `${dbPath}.tmp`;
    await writeFile(temp, JSON.stringify(next));
    await rename(temp, dbPath);
  }
  const repo = repositoryFor({ read, write, encrypt: true });
  return {
    ...repo,
    listConnections: () => lock(() => repo.listConnections()),
    readConnection: (provider) => lock(() => repo.readConnection(provider)),
    writeConnection: (row) => lock(() => repo.writeConnection(row)),
    deleteConnection: (provider) => lock(() => repo.deleteConnection(provider)),
    putState: (state, provider, payload) => lock(() => repo.putState(state, provider, payload)),
    takeState: (state) => lock(() => repo.takeState(state)),
    findLink: (provider, purpose, subjectId) => lock(() => repo.findLink(provider, purpose, subjectId)),
    saveLink: (link) => lock(() => repo.saveLink(link)),
    listLinks: (provider, purpose) => lock(() => repo.listLinks(provider, purpose)),
    savePush: (push) => lock(() => repo.savePush(push)),
    listPushes: () => lock(() => repo.listPushes()),
    hasEvent: (id) => lock(() => repo.hasEvent(id)),
    recordEvent: (event) => lock(() => repo.recordEvent(event)),
    claimEvent: (event) => lock(() => repo.claimEvent(event)),
    releaseEvent: (id) => lock(() => repo.releaseEvent(id)),
    swapConnection: (row, expectedUpdatedAt) => lock(() => repo.swapConnection(row, expectedUpdatedAt)),
    pruneExpired: (now) => lock(() => repo.pruneExpired(now)),
    readSubscription: (profileId) => lock(() => repo.readSubscription(profileId)),
    findSubscription: (provider, externalId) => lock(() => repo.findSubscription(provider, externalId)),
    saveSubscription: (row) => lock(() => repo.saveSubscription(row)),
    listSubscriptions: () => lock(() => repo.listSubscriptions()),
  };
}

function lock<T>(work: () => Promise<T>): Promise<T> {
  const run = fileChain.then(work, work);
  fileChain = run.then(() => undefined, () => undefined);
  return run;
}

function parseFile(raw: string): FileDb {
  const parsed = JSON.parse(raw) as Partial<FileDb>;
  return {
    connections: Array.isArray(parsed.connections) ? parsed.connections.flatMap(parseSecret) : [],
    links: Array.isArray(parsed.links) ? parsed.links.flatMap(parseLink) : [],
    pushes: Array.isArray(parsed.pushes) ? parsed.pushes.flatMap(parsePush) : [],
    states: Array.isArray(parsed.states) ? parsed.states.flatMap(parseState) : [],
    events: Array.isArray(parsed.events) ? parsed.events.flatMap(parseEvent) : [],
    subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions.flatMap((row) => parseSubscription(row) ?? []) : [],
  };
}

function parseSubscription(value: unknown): ClientSubscription | null {
  const row = asRecord(value);
  const tier = typeof row.tier === "string" && isBookkeepingTier(row.tier) ? row.tier : null;
  const status = typeof row.status === "string" && isSubscriptionStatus(row.status) ? row.status : null;
  if (typeof row.profileId !== "string" || typeof row.externalId !== "string" || !tier || !status || typeof row.amountCents !== "number") return null;
  return {
    profileId: row.profileId,
    provider: row.provider === "quickbooks" ? "quickbooks" : "stripe",
    externalId: row.externalId,
    tier,
    amountCents: row.amountCents,
    status,
    startedAt: typeof row.startedAt === "string" ? row.startedAt : new Date(0).toISOString(),
    canceledAt: typeof row.canceledAt === "string" ? row.canceledAt : null,
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : new Date(0).toISOString(),
  };
}

function subscriptionFromRow(value: unknown): ClientSubscription | null {
  const row = asRecord(value);
  return parseSubscription({
    profileId: row.profile_id,
    provider: row.provider,
    externalId: row.external_id,
    tier: row.tier,
    amountCents: row.amount_cents,
    status: row.status,
    startedAt: row.started_at,
    canceledAt: row.canceled_at,
    updatedAt: row.updated_at,
  });
}

function parseEvent(value: unknown): StoredEvent[] {
  const row = asRecord(value);
  if (typeof row.id !== "string" || typeof row.type !== "string") return [];
  return [{
    id: row.id,
    type: row.type,
    account: typeof row.account === "string" ? row.account : "",
    receivedAt: typeof row.receivedAt === "string" ? row.receivedAt : new Date(0).toISOString(),
  }];
}

function parseSecret(value: unknown): SecretRow[] {
  const row = asRecord(value);
  const provider = asProvider(row.provider);
  if (!provider) return [];
  return [{
    provider,
    tokenEncrypted: typeof row.tokenEncrypted === "string" ? row.tokenEncrypted : null,
    refreshEncrypted: typeof row.refreshEncrypted === "string" ? row.refreshEncrypted : null,
    expiresAt: typeof row.expiresAt === "string" ? row.expiresAt : null,
    accountLabel: typeof row.accountLabel === "string" ? row.accountLabel : "",
    config: asRecord(row.config),
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : new Date(0).toISOString(),
  }];
}

function parseLink(value: unknown): IntegrationLink[] {
  const row = asRecord(value);
  const provider = asProvider(row.provider);
  if (!provider || typeof row.purpose !== "string" || typeof row.subjectId !== "string" || typeof row.externalId !== "string") return [];
  return [{
    provider,
    purpose: row.purpose,
    profileId: typeof row.profileId === "string" ? row.profileId : null,
    returnId: typeof row.returnId === "string" ? row.returnId : null,
    subjectId: row.subjectId,
    externalId: row.externalId,
    meta: asRecord(row.meta),
  }];
}

function parsePush(value: unknown): IntegrationPush[] {
  const row = asRecord(value);
  const provider = asProvider(row.provider);
  if (!provider || typeof row.action !== "string" || typeof row.subjectId !== "string") return [];
  const status = row.status === "pending" || row.status === "sent" || row.status === "failed" ? row.status : null;
  if (!status) return [];
  return [{
    provider,
    action: row.action,
    profileId: typeof row.profileId === "string" ? row.profileId : null,
    returnId: typeof row.returnId === "string" ? row.returnId : null,
    subjectId: row.subjectId,
    status,
    error: typeof row.error === "string" ? row.error : "",
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : new Date(0).toISOString(),
  }];
}

function parseState(value: unknown): FileState[] {
  const row = asRecord(value);
  const provider = asProvider(row.provider);
  if (!provider || typeof row.state !== "string" || typeof row.createdAt !== "string") return [];
  return [{ state: row.state, provider, payload: typeof row.payload === "string" ? row.payload : "", createdAt: row.createdAt }];
}

function supabaseRepository(client: SupabaseClient): IntegrationsRepository {
  return {
    async listConnections() {
      const { data, error } = await client.from("firm_connections").select("*");
      if (error) throw new Error(error.message);
      return (data ?? []).flatMap(connectionFromRow);
    },
    async readConnection(provider) {
      const { data, error } = await client.from("firm_connections").select("*").eq("provider", provider).maybeSingle();
      if (error) throw new Error(error.message);
      return data ? connectionFromRow(data)[0] ?? null : null;
    },
    async writeConnection(row) {
      const secret = secretConnection(row);
      const { error } = await client.from("firm_connections").upsert({
        provider: secret.provider,
        token_encrypted: secret.tokenEncrypted,
        refresh_encrypted: secret.refreshEncrypted,
        expires_at: secret.expiresAt,
        account_label: secret.accountLabel,
        config: secret.config,
        updated_at: secret.updatedAt,
      });
      if (error) throw new Error(error.message);
    },
    async deleteConnection(provider) {
      const { error } = await client.from("firm_connections").delete().eq("provider", provider);
      if (error) throw new Error(error.message);
    },
    async putState(state, provider, payload = "") {
      const { error } = await client.from("oauth_states").upsert({ state, provider, payload, created_at: new Date().toISOString() });
      if (error) throw new Error(error.message);
    },
    async takeState(state) {
      const { data, error } = await client.from("oauth_states").select("*").eq("state", state).maybeSingle();
      if (error) throw new Error(error.message);
      await client.from("oauth_states").delete().eq("state", state);
      const row = asRecord(data);
      const provider = asProvider(row.provider);
      const createdAt = typeof row.created_at === "string" ? row.created_at : "";
      if (!provider || Date.now() - Date.parse(createdAt) > stateWindow) return null;
      return { provider, payload: typeof row.payload === "string" ? row.payload : "" };
    },
    async findLink(provider, purpose, subjectId) {
      const { data, error } = await client.from("integration_links").select("*").eq("provider", provider).eq("purpose", purpose).eq("subject_id", subjectId).maybeSingle();
      if (error) throw new Error(error.message);
      return data ? linkFromRow(data) : null;
    },
    async saveLink(link) {
      const { error } = await client.from("integration_links").upsert({
        provider: link.provider,
        purpose: link.purpose,
        profile_id: link.profileId,
        return_id: link.returnId,
        subject_id: link.subjectId,
        external_id: link.externalId,
        meta: link.meta,
        updated_at: new Date().toISOString(),
      });
      if (error) throw new Error(error.message);
    },
    async listLinks(provider, purpose) {
      let query = client.from("integration_links").select("*").eq("provider", provider);
      if (purpose) query = query.eq("purpose", purpose);
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data ?? []).flatMap((row) => {
        const link = linkFromRow(row);
        return link ? [link] : [];
      });
    },
    async savePush(push) {
      const { error } = await client.from("integration_pushes").upsert({
        provider: push.provider,
        action: push.action,
        profile_id: push.profileId,
        return_id: push.returnId,
        subject_id: push.subjectId,
        status: push.status,
        error: push.error.slice(0, 500),
        updated_at: new Date().toISOString(),
      });
      if (error) throw new Error(error.message);
    },
    async listPushes() {
      const { data, error } = await client.from("integration_pushes").select("*");
      if (error) throw new Error(error.message);
      return (data ?? []).flatMap((row) => {
        const push = pushFromRow(row);
        return push ? [push] : [];
      });
    },
    async hasEvent(id) {
      const { data, error } = await client.from("stripe_events").select("id").eq("id", id).maybeSingle();
      if (error) throw new Error(error.message);
      return Boolean(data);
    },
    async recordEvent(event) {
      const { error } = await client.from("stripe_events").upsert(
        { id: event.id, type: event.type, account: event.account, received_at: new Date().toISOString() },
        { onConflict: "id", ignoreDuplicates: true },
      );
      if (error) throw new Error(error.message);
    },
    async claimEvent(event) {
      const { error } = await client.from("stripe_events").insert({ id: event.id, type: event.type, account: event.account, received_at: new Date().toISOString() });
      if (error?.code === "23505") return false;
      if (error) throw new Error(error.message);
      return true;
    },
    async releaseEvent(id) {
      const { error } = await client.from("stripe_events").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    async swapConnection(row, expectedUpdatedAt) {
      const secret = secretConnection(row);
      const { data, error } = await client.from("firm_connections").update({
        token_encrypted: secret.tokenEncrypted,
        refresh_encrypted: secret.refreshEncrypted,
        expires_at: secret.expiresAt,
        account_label: secret.accountLabel,
        config: secret.config,
        updated_at: secret.updatedAt,
      }).eq("provider", row.provider).eq("updated_at", expectedUpdatedAt).select("provider");
      if (error) throw new Error(error.message);
      return (data ?? []).length > 0;
    },
    async pruneExpired(now) {
      const states = await client.from("oauth_states").delete().lt("created_at", new Date(now.getTime() - stateWindow).toISOString());
      if (states.error) throw new Error(states.error.message);
      const events = await client.from("stripe_events").delete().lt("received_at", new Date(now.getTime() - eventWindow).toISOString());
      if (events.error && events.error.code !== "PGRST205" && events.error.code !== "42P01") throw new Error(events.error.message);
    },
    async readSubscription(profileId) {
      const { data, error } = await client.from("subscriptions").select("*").eq("profile_id", profileId).maybeSingle();
      if (error) throw new Error(error.message);
      return data ? subscriptionFromRow(data) : null;
    },
    async findSubscription(provider, externalId) {
      const { data, error } = await client.from("subscriptions").select("*").eq("provider", provider).eq("external_id", externalId).maybeSingle();
      if (error) throw new Error(error.message);
      return data ? subscriptionFromRow(data) : null;
    },
    async saveSubscription(row) {
      const { error } = await client.from("subscriptions").upsert({
        profile_id: row.profileId,
        provider: row.provider,
        external_id: row.externalId,
        tier: row.tier,
        amount_cents: row.amountCents,
        status: row.status,
        started_at: row.startedAt,
        canceled_at: row.canceledAt,
        updated_at: row.updatedAt,
      });
      if (error) throw new Error(error.message);
    },
    async listSubscriptions() {
      const { data, error } = await client.from("subscriptions").select("*");
      if (error) throw new Error(error.message);
      return (data ?? []).flatMap((row) => subscriptionFromRow(row) ?? []);
    },
  };
}

function connectionFromRow(value: unknown): StoredConnection[] {
  const row = asRecord(value);
  const provider = asProvider(row.provider);
  if (!provider) return [];
  const tokenEncrypted = typeof row.token_encrypted === "string" ? row.token_encrypted : null;
  const refreshEncrypted = typeof row.refresh_encrypted === "string" ? row.refresh_encrypted : null;
  return [{
    provider,
    token: tokenEncrypted ? decryptText(tokenEncrypted) : null,
    refresh: refreshEncrypted ? decryptText(refreshEncrypted) : null,
    expiresAt: typeof row.expires_at === "string" ? row.expires_at : null,
    accountLabel: typeof row.account_label === "string" ? row.account_label : "",
    config: asRecord(row.config),
    updatedAt: typeof row.updated_at === "string" ? row.updated_at : new Date(0).toISOString(),
  }];
}

function linkFromRow(value: unknown): IntegrationLink | null {
  const row = asRecord(value);
  const provider = asProvider(row.provider);
  if (!provider || typeof row.purpose !== "string" || typeof row.subject_id !== "string" || typeof row.external_id !== "string") return null;
  return {
    provider,
    purpose: row.purpose,
    profileId: typeof row.profile_id === "string" ? row.profile_id : null,
    returnId: typeof row.return_id === "string" ? row.return_id : null,
    subjectId: row.subject_id,
    externalId: row.external_id,
    meta: asRecord(row.meta),
  };
}

function pushFromRow(value: unknown): IntegrationPush | null {
  const row = asRecord(value);
  const provider = asProvider(row.provider);
  const status = row.status === "pending" || row.status === "sent" || row.status === "failed" ? row.status : null;
  if (!provider || !status || typeof row.action !== "string" || typeof row.subject_id !== "string") return null;
  return {
    provider,
    action: row.action,
    profileId: typeof row.profile_id === "string" ? row.profile_id : null,
    returnId: typeof row.return_id === "string" ? row.return_id : null,
    subjectId: row.subject_id,
    status,
    error: typeof row.error === "string" ? row.error : "",
    updatedAt: typeof row.updated_at === "string" ? row.updated_at : new Date(0).toISOString(),
  };
}

let cached: IntegrationsRepository | null = null;

export function getIntegrations(): IntegrationsRepository {
  if (cached) return cached;
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) cached = supabaseRepository(createClient(url, key, { auth: { persistSession: false } }));
  else if (process.env.NODE_ENV === "production") throw new Error("Configure Supabase before connecting integrations in production.");
  else cached = fileRepository();
  return cached;
}
