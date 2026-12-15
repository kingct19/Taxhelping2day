import { createHash, randomBytes } from "crypto";
import { getIntegrations, isProvider, type Provider, type StoredConnection } from "@/lib/integrations/repository";

const labels: Record<Provider, string> = {
  google: "Google Drive",
  monday: "Monday.com",
  quickbooks: "QuickBooks",
  resend: "Resend",
  stripe: "Stripe",
};

export function providerLabel(provider: Provider): string {
  return labels[provider];
}

export function appConfigured(provider: Provider): boolean {
  switch (provider) {
    case "google":
      return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
    case "monday":
      return Boolean(process.env.MONDAY_CLIENT_ID && process.env.MONDAY_CLIENT_SECRET);
    case "quickbooks":
      return Boolean(process.env.INTUIT_CLIENT_ID && process.env.INTUIT_CLIENT_SECRET);
    case "resend":
      return Boolean(process.env.RESEND_OAUTH_CLIENT_ID && process.env.RESEND_OAUTH_CLIENT_SECRET);
    case "stripe":
      return Boolean(process.env.STRIPE_CONNECT_CLIENT_ID && process.env.STRIPE_SECRET_KEY);
    default: {
      const exhaustive: never = provider;
      return exhaustive;
    }
  }
}

export function redirectUri(origin: string, provider: Provider): string {
  switch (provider) {
    case "google":
      return process.env.GOOGLE_REDIRECT_URI || `${origin}/api/integrations/google/callback`;
    case "monday":
      return process.env.MONDAY_REDIRECT_URI || `${origin}/api/integrations/monday/callback`;
    case "quickbooks":
      return process.env.INTUIT_REDIRECT_URI || `${origin}/api/integrations/quickbooks/callback`;
    case "resend":
      return process.env.RESEND_REDIRECT_URI || `${origin}/api/integrations/resend/callback`;
    case "stripe":
      return process.env.STRIPE_CONNECT_REDIRECT_URI || `${origin}/api/integrations/stripe/callback`;
    default: {
      const exhaustive: never = provider;
      return exhaustive;
    }
  }
}

export function requireProvider(value: string): Provider {
  if (!isProvider(value)) throw new Error("Unknown integration.");
  return value;
}

export async function saveOauthState(provider: Provider, payload = ""): Promise<string> {
  const state = randomBytes(16).toString("hex");
  await getIntegrations().putState(state, provider, payload);
  return state;
}

export async function readOauthState(state: string, provider: Provider): Promise<string> {
  const saved = await getIntegrations().takeState(state);
  if (!saved || saved.provider !== provider) throw new Error("The sign-in expired. Connect again.");
  return saved.payload;
}

export function codeChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function codeVerifier(): string {
  return randomBytes(32).toString("base64url");
}

export function expiresAt(seconds: number): string {
  return new Date(Date.now() + seconds * 1000).toISOString();
}

export async function currentAccess(
  provider: Provider,
  refresh: (refreshToken: string) => Promise<{ access: string; refresh: string; expiresAt: string }>,
): Promise<StoredConnection & { access: string }> {
  const repo = getIntegrations();
  const connection = await repo.readConnection(provider);
  if (!connection?.token && !connection?.refresh) throw new Error(`${providerLabel(provider)} is not connected.`);
  if (connection.token && (!connection.expiresAt || Date.parse(connection.expiresAt) > Date.now() + 60_000)) {
    return { ...connection, access: connection.token };
  }
  if (!connection.refresh) throw new Error(`Reconnect ${providerLabel(provider)}.`);
  let next: Awaited<ReturnType<typeof refresh>>;
  try {
    next = await refresh(connection.refresh);
  } catch (error) {
    const latest = await refreshedElsewhere(provider, connection);
    if (latest) return latest;
    if (error instanceof ReconnectNeeded) await markReconnect(connection);
    throw error;
  }
  const saved: StoredConnection = {
    ...connection,
    token: next.access,
    refresh: next.refresh,
    expiresAt: next.expiresAt,
    updatedAt: new Date().toISOString(),
  };
  if (await repo.swapConnection(saved, connection.updatedAt)) return { ...saved, access: next.access };
  return (await refreshedElsewhere(provider, connection)) ?? { ...saved, access: next.access };
}

async function refreshedElsewhere(provider: Provider, seen: StoredConnection): Promise<(StoredConnection & { access: string }) | null> {
  const latest = await getIntegrations().readConnection(provider);
  if (!latest?.token || latest.updatedAt === seen.updatedAt) return null;
  if (latest.expiresAt && Date.parse(latest.expiresAt) <= Date.now() + 60_000) return null;
  return { ...latest, access: latest.token };
}

export async function writeConnection(row: StoredConnection): Promise<void> {
  await getIntegrations().writeConnection(row);
}

export class ReconnectNeeded extends Error {}

export async function markReconnect(connection: StoredConnection): Promise<void> {
  await getIntegrations().swapConnection({
    ...connection,
    token: null,
    refresh: null,
    expiresAt: null,
    config: { ...connection.config, needsReconnect: true },
    updatedAt: new Date().toISOString(),
  }, connection.updatedAt);
}

export function needsReconnect(connection: StoredConnection | null): boolean {
  return Boolean(connection && !connection.token && !connection.refresh && connection.config.needsReconnect === true);
}

type TokenBody = {
  access_token?: unknown;
  refresh_token?: unknown;
  expires_in?: unknown;
  error?: unknown;
  error_description?: unknown;
};

export function tokenPair(body: TokenBody, previousRefresh: string | null): { access: string; refresh: string; expiresAt: string } {
  if (typeof body.access_token !== "string" || !body.access_token) {
    const detail = typeof body.error_description === "string" ? body.error_description : "The sign-in did not return a token.";
    if (body.error === "invalid_grant") throw new ReconnectNeeded(detail);
    throw new Error(detail);
  }
  const refresh = typeof body.refresh_token === "string" && body.refresh_token ? body.refresh_token : previousRefresh ?? "";
  const seconds = typeof body.expires_in === "number" ? body.expires_in : 3600;
  return { access: body.access_token, refresh, expiresAt: expiresAt(seconds) };
}
