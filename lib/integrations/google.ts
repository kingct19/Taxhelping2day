import { readGoogleConfig, type GoogleConfig } from "@/lib/integrations/config";
import { appConfigured, currentAccess, readOauthState, redirectUri, saveOauthState, tokenPair, writeConnection } from "@/lib/integrations/oauth";
import { getIntegrations, type StoredConnection } from "@/lib/integrations/repository";
import { fileTransferTimeoutMs, providerFetch } from "@/lib/provider-fetch";

const driveFolder = "application/vnd.google-apps.folder";
const rootName = "Tax Helping 2Day Clients";

export function googleConfigured(): boolean {
  return appConfigured("google");
}

export async function googleAuthorizeUrl(origin: string): Promise<string> {
  const state = await saveOauthState("google");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID ?? "");
  url.searchParams.set("redirect_uri", redirectUri(origin, "google"));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "https://www.googleapis.com/auth/drive");
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", state);
  return url.toString();
}

export async function finishGoogle(origin: string, code: string, state: string): Promise<void> {
  await readOauthState(state, "google");
  const body = await tokenRequest({
    code,
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    redirect_uri: redirectUri(origin, "google"),
    grant_type: "authorization_code",
  });
  const tokens = tokenPair(body, null);
  const previous = readGoogleConfig((await getIntegrations().readConnection("google"))?.config);
  const connection: StoredConnection = {
    provider: "google",
    token: tokens.access,
    refresh: tokens.refresh,
    expiresAt: tokens.expiresAt,
    accountLabel: previous.rootFolderName || "Google Drive",
    config: previous.rootFolderId ? previous : {},
    updatedAt: new Date().toISOString(),
  };
  await writeConnection(connection);
  if (!previous.rootFolderId) {
    const folder = await createDriveFolder(null, rootName);
    connection.config = { rootFolderId: folder.id, rootFolderName: folder.name, backupFolderId: previous.backupFolderId };
    connection.accountLabel = folder.name;
    connection.updatedAt = new Date().toISOString();
    await writeConnection(connection);
  }
}

export async function googleRoot(): Promise<GoogleConfig | null> {
  const connection = await getIntegrations().readConnection("google");
  if (!connection?.token && !connection?.refresh) return null;
  return readGoogleConfig(connection.config);
}

export async function createDriveFolder(parentId: string | null, name: string): Promise<{ id: string; name: string }> {
  const access = await driveAccess();
  const response = await providerFetch("https://www.googleapis.com/drive/v3/files", {
    method: "POST",
    headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      name,
      mimeType: driveFolder,
      ...(parentId ? { parents: [parentId] } : {}),
    }),
  });
  const body = await response.json() as { id?: unknown; name?: unknown; error?: { message?: unknown } };
  if (!response.ok || typeof body.id !== "string") {
    throw new Error(typeof body.error?.message === "string" ? body.error.message : "Google Drive could not create the folder.");
  }
  return { id: body.id, name: typeof body.name === "string" ? body.name : name };
}

export async function findDriveFolder(parentId: string, name: string): Promise<{ id: string; name: string } | null> {
  const access = await driveAccess();
  const escaped = name.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const query = `name = '${escaped}' and mimeType = '${driveFolder}' and '${parentId}' in parents and trashed = false`;
  const url = new URL("https://www.googleapis.com/drive/v3/files");
  url.searchParams.set("q", query);
  url.searchParams.set("fields", "files(id,name)");
  url.searchParams.set("pageSize", "5");
  const response = await providerFetch(url, { headers: { Authorization: `Bearer ${access}` } });
  const body = await response.json() as { files?: { id?: string; name?: string }[]; error?: { message?: string } };
  if (!response.ok) return null;
  const match = body.files?.find((file) => file.name === name && file.id);
  if (!match?.id) return null;
  return { id: match.id, name: match.name ?? name };
}

export type DriveChild = { id: string; name: string; folder: boolean };

export async function listDriveChildren(parentId: string): Promise<DriveChild[]> {
  const access = await driveAccess();
  const children: DriveChild[] = [];
  let pageToken = "";
  do {
    const url = new URL("https://www.googleapis.com/drive/v3/files");
    url.searchParams.set("q", `'${parentId}' in parents and trashed = false`);
    url.searchParams.set("fields", "nextPageToken,files(id,name,mimeType)");
    url.searchParams.set("pageSize", "100");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const response = await providerFetch(url, { headers: { Authorization: `Bearer ${access}` } });
    const body = await response.json() as { nextPageToken?: string; files?: { id?: string; name?: string; mimeType?: string }[]; error?: { message?: string } };
    if (!response.ok) throw new Error(body.error?.message || "Google Drive could not list the folder.");
    for (const file of body.files ?? []) {
      if (!file.id || !file.name) continue;
      children.push({ id: file.id, name: file.name, folder: file.mimeType === driveFolder });
    }
    pageToken = body.nextPageToken ?? "";
  } while (pageToken && children.length < 500);
  return children;
}

export async function copyDriveFile(fileId: string, parentId: string, name: string): Promise<string> {
  const access = await driveAccess();
  const response = await providerFetch(`https://www.googleapis.com/drive/v3/files/${fileId}/copy`, {
    method: "POST",
    headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name, parents: [parentId] }),
  }, fileTransferTimeoutMs);
  const body = await response.json() as { id?: unknown; error?: { message?: unknown } };
  if (!response.ok || typeof body.id !== "string") {
    throw new Error(typeof body.error?.message === "string" ? body.error.message : "Google Drive could not copy the file.");
  }
  return body.id;
}

export async function uploadDriveFile(parentId: string, name: string, contentType: string, bytes: Buffer): Promise<string> {
  const access = await driveAccess();
  const boundary = `taxhelping2day${Date.now()}`;
  const meta = JSON.stringify({ name, parents: [parentId] });
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${contentType}\r\n\r\n`),
    bytes,
    Buffer.from(`\r\n--${boundary}--`),
  ]);
  const response = await providerFetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", {
    method: "POST",
    headers: { Authorization: `Bearer ${access}`, "Content-Type": `multipart/related; boundary=${boundary}` },
    body: new Uint8Array(body),
  }, fileTransferTimeoutMs);
  const parsed = await response.json() as { id?: unknown; error?: { message?: unknown } };
  if (!response.ok || typeof parsed.id !== "string") {
    throw new Error(typeof parsed.error?.message === "string" ? parsed.error.message : "Google Drive could not store the file.");
  }
  return parsed.id;
}

export async function uploadLargeDriveFile(parentId: string, name: string, contentType: string, bytes: Buffer): Promise<string> {
  const access = await driveAccess();
  const session = await providerFetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${access}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": contentType,
      "X-Upload-Content-Length": String(bytes.length),
    },
    body: JSON.stringify({ name, parents: [parentId] }),
  });
  const location = session.headers.get("location");
  if (!session.ok || !location) throw new Error("Google Drive could not start the upload.");
  const response = await providerFetch(location, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: new Uint8Array(bytes),
  }, fileTransferTimeoutMs);
  const parsed = await response.json() as { id?: unknown; error?: { message?: unknown } };
  if (!response.ok || typeof parsed.id !== "string") {
    throw new Error(typeof parsed.error?.message === "string" ? parsed.error.message : "Google Drive could not store the file.");
  }
  return parsed.id;
}

export async function revokeGoogle(token: string): Promise<void> {
  if (!token) return;
  await providerFetch("https://oauth2.googleapis.com/revoke", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }),
  });
}

async function driveAccess(): Promise<string> {
  const session = await currentAccess("google", refreshGoogle);
  return session.access;
}

async function refreshGoogle(refreshToken: string): Promise<{ access: string; refresh: string; expiresAt: string }> {
  const body = await tokenRequest({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
  return tokenPair(body, refreshToken);
}

async function tokenRequest(fields: Record<string, string>): Promise<{ access_token?: unknown; refresh_token?: unknown; expires_in?: unknown; error_description?: unknown }> {
  const response = await providerFetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields),
  });
  return response.json() as Promise<{ access_token?: unknown; refresh_token?: unknown; expires_in?: unknown; error_description?: unknown }>;
}
