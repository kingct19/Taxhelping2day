import { randomBytes } from "crypto";
import { codeChallenge, markReconnect, readOauthState, redirectUri, saveOauthState, tokenPair, writeConnection } from "@/lib/integrations/oauth";
import { getIntegrations } from "@/lib/integrations/repository";
import { providerFetch } from "@/lib/provider-fetch";

const authorizeUrl = "https://api.resend.com/oauth/authorize";
const tokenUrl = "https://api.resend.com/oauth/token";
const revokeUrl = "https://api.resend.com/oauth/revoke";
const scope = "full_access";
const userAgent = "TaxHelping2Day";

type TokenBody = {
  access_token?: unknown;
  refresh_token?: unknown;
  expires_in?: unknown;
  error?: unknown;
  error_description?: unknown;
};

let accessQueue: Promise<string> | null = null;

export async function resendAuthorizeUrl(origin: string): Promise<string> {
  const verifier = randomBytes(64).toString("base64url");
  const state = await saveOauthState("resend", verifier);
  const url = new URL(authorizeUrl);
  url.searchParams.set("client_id", process.env.RESEND_OAUTH_CLIENT_ID ?? "");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", redirectUri(origin, "resend"));
  url.searchParams.set("scope", scope);
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", codeChallenge(verifier));
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

export async function finishResend(origin: string, code: string, state: string): Promise<void> {
  const verifier = await readOauthState(state, "resend");
  if (!verifier) throw new Error("The sign-in expired. Connect again.");
  const tokens = await exchange(new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri(origin, "resend"),
    code_verifier: verifier,
  }));
  const existing = await getIntegrations().readConnection("resend");
  await writeConnection({
    provider: "resend",
    token: tokens.access,
    refresh: tokens.refresh,
    expiresAt: tokens.expiresAt,
    accountLabel: existing?.accountLabel || "Resend",
    config: existing?.config ?? {},
    updatedAt: new Date().toISOString(),
  });
}

export function resendAccess(): Promise<string> {
  if (!accessQueue) {
    accessQueue = loadResendAccess().finally(() => {
      accessQueue = null;
    });
  }
  return accessQueue;
}

export async function revokeResend(refreshToken: string): Promise<void> {
  if (!refreshToken) return;
  await providerFetch(revokeUrl, {
    method: "POST",
    headers: authHeaders(),
    body: new URLSearchParams({ token: refreshToken, token_type_hint: "refresh_token" }),
  });
}

async function loadResendAccess(): Promise<string> {
  const repo = getIntegrations();
  const connection = await repo.readConnection("resend");
  if (!connection?.token && !connection?.refresh) throw new Error("Reconnect Resend.");
  if (connection.token && (!connection.expiresAt || Date.parse(connection.expiresAt) > Date.now() + 60_000)) return connection.token;
  if (!connection.refresh) throw new Error("Reconnect Resend.");
  const used = connection.refresh;
  const body = await tokenRequest(new URLSearchParams({ grant_type: "refresh_token", refresh_token: used }));
  const latest = await repo.readConnection("resend");
  if (typeof body.access_token !== "string" || typeof body.refresh_token !== "string" || !body.refresh_token) {
    if (latest?.token && latest.refresh !== used && fresh(latest.expiresAt)) return latest.token;
    const detail = typeof body.error_description === "string" ? body.error_description : "Reconnect Resend.";
    if (body.error === "invalid_grant") await markReconnect(latest ?? connection);
    throw new Error(detail);
  }
  if (latest?.token && latest.refresh && latest.refresh !== used && fresh(latest.expiresAt)) return latest.token;
  const tokens = tokenPair(body, null);
  const base = latest ?? connection;
  await repo.swapConnection({
    ...base,
    token: tokens.access,
    refresh: tokens.refresh,
    expiresAt: tokens.expiresAt,
    updatedAt: new Date().toISOString(),
  }, base.updatedAt);
  return tokens.access;
}

function fresh(expiresAt: string | null): boolean {
  return Boolean(expiresAt && Date.parse(expiresAt) > Date.now() + 60_000);
}

async function exchange(form: URLSearchParams): Promise<{ access: string; refresh: string; expiresAt: string }> {
  const body = await tokenRequest(form);
  const tokens = tokenPair(body, null);
  if (!tokens.refresh) throw new Error("Reconnect Resend.");
  return tokens;
}

async function tokenRequest(form: URLSearchParams): Promise<TokenBody> {
  const response = await providerFetch(tokenUrl, { method: "POST", headers: authHeaders(), body: form });
  return await response.json() as TokenBody;
}

function authHeaders(): HeadersInit {
  const id = encodeURIComponent(process.env.RESEND_OAUTH_CLIENT_ID ?? "");
  const secret = encodeURIComponent(process.env.RESEND_OAUTH_CLIENT_SECRET ?? "");
  return {
    Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
    "Content-Type": "application/x-www-form-urlencoded",
    "User-Agent": userAgent,
  };
}
