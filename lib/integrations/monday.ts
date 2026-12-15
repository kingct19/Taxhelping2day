import { readMondayConfig, type MondayConfig } from "@/lib/integrations/config";
import { appConfigured, codeChallenge, codeVerifier, currentAccess, readOauthState, redirectUri, saveOauthState, tokenPair, writeConnection } from "@/lib/integrations/oauth";
import { getIntegrations, type StoredConnection } from "@/lib/integrations/repository";
import { providerFetch } from "@/lib/provider-fetch";

const scopes = "me:read boards:read boards:write";

export type MondayBoard = { id: string; name: string };
export type MondayColumn = { id: string; title: string; type: string };

export function mondayConfigured(): boolean {
  return appConfigured("monday");
}

export async function mondayAuthorizeUrl(origin: string): Promise<string> {
  const verifier = codeVerifier();
  const state = await saveOauthState("monday", verifier);
  const url = new URL("https://auth.monday.com/oauth2/authorize");
  url.searchParams.set("client_id", process.env.MONDAY_CLIENT_ID ?? "");
  url.searchParams.set("redirect_uri", redirectUri(origin, "monday"));
  url.searchParams.set("state", state);
  url.searchParams.set("scope", scopes);
  url.searchParams.set("code_challenge", codeChallenge(verifier));
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("force_install_if_needed", "true");
  return url.toString();
}

export async function finishMonday(origin: string, code: string, state: string): Promise<void> {
  const verifier = await readOauthState(state, "monday");
  const response = await providerFetch("https://auth.monday.com/oauth_ms/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "authorization_code",
      client_id: process.env.MONDAY_CLIENT_ID ?? "",
      client_secret: process.env.MONDAY_CLIENT_SECRET ?? "",
      code,
      redirect_uri: redirectUri(origin, "monday"),
      code_verifier: verifier,
    }),
  });
  const body = await response.json() as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown; error_description?: unknown };
  const tokens = tokenPair(body, null);
  const existing = await getIntegrations().readConnection("monday");
  const connection: StoredConnection = {
    provider: "monday",
    token: tokens.access,
    refresh: tokens.refresh,
    expiresAt: tokens.expiresAt,
    accountLabel: "Monday.com",
    config: existing?.config ?? {},
    updatedAt: new Date().toISOString(),
  };
  await writeConnection(connection);
  const me = await mondayQuery<{ me?: { name?: string } }>("query { me { name } }");
  if (me.me?.name) {
    connection.accountLabel = me.me.name;
    connection.updatedAt = new Date().toISOString();
    await writeConnection(connection);
  }
}

export async function mondayConfig(): Promise<MondayConfig | null> {
  const connection = await getIntegrations().readConnection("monday");
  if (!connection?.token && !connection?.refresh) return null;
  return readMondayConfig(connection.config);
}

export async function listMondayBoards(): Promise<MondayBoard[]> {
  const data = await mondayQuery<{ boards?: { id: string; name: string }[] }>("query { boards(limit: 100) { id name } }");
  return (data.boards ?? []).map((board) => ({ id: String(board.id), name: board.name }));
}

export async function listMondayColumns(boardId: string): Promise<MondayColumn[]> {
  const data = await mondayQuery<{ boards?: { columns?: MondayColumn[] }[] }>(
    "query ($ids: [ID!]) { boards(ids: $ids) { columns { id title type } } }",
    { ids: [boardId] },
  );
  return data.boards?.[0]?.columns ?? [];
}

export async function findMondayItem(boardId: string, name: string): Promise<string | null> {
  try {
    const data = await mondayQuery<{ items_page_by_column_values?: { items?: { id?: string; name?: string }[] } }>(
      "query ($board: ID!, $name: String!) { items_page_by_column_values(board_id: $board, limit: 5, columns: [{column_id: \"name\", column_values: [$name]}]) { items { id name } } }",
      { board: boardId, name },
    );
    const match = data.items_page_by_column_values?.items?.find((item) => item.name === name && item.id);
    return match?.id ? String(match.id) : null;
  } catch {
    return null;
  }
}

export async function exportMondayBoard(boardId: string): Promise<{ id: string; name: string; columns: { id: string; text: string }[] }[]> {
  const rows: { id: string; name: string; columns: { id: string; text: string }[] }[] = [];
  let cursor: string | null = null;
  do {
    const data: { boards?: { items_page?: { cursor?: string | null; items?: { id?: string; name?: string; column_values?: { id?: string; text?: string | null }[] }[] } }[] } = await mondayQuery(
      "query ($ids: [ID!], $cursor: String) { boards(ids: $ids) { items_page(limit: 200, cursor: $cursor) { cursor items { id name column_values { id text } } } } }",
      { ids: [boardId], cursor },
    );
    const page: { cursor?: string | null; items?: { id?: string; name?: string; column_values?: { id?: string; text?: string | null }[] }[] } | undefined = data.boards?.[0]?.items_page;
    for (const item of page?.items ?? []) {
      if (!item.id) continue;
      rows.push({
        id: String(item.id),
        name: item.name ?? "",
        columns: (item.column_values ?? []).map((column) => ({ id: column.id ?? "", text: column.text ?? "" })),
      });
    }
    cursor = page?.cursor ?? null;
  } while (cursor && rows.length < 2000);
  return rows;
}

export async function createMondayItem(boardId: string, name: string, columnValues: Record<string, unknown>): Promise<string> {
  const data = await mondayQuery<{ create_item?: { id?: string } }>(
    "mutation ($board: ID!, $name: String!, $values: JSON!) { create_item(board_id: $board, item_name: $name, column_values: $values) { id } }",
    { board: boardId, name, values: columnValues },
  );
  if (!data.create_item?.id) throw new Error("Monday did not create the client row.");
  return String(data.create_item.id);
}

export async function updateMondayItem(boardId: string, itemId: string, columnValues: Record<string, unknown>): Promise<void> {
  await mondayQuery(
    "mutation ($board: ID!, $item: ID!, $values: JSON!) { change_multiple_column_values(board_id: $board, item_id: $item, column_values: $values) { id } }",
    { board: boardId, item: itemId, values: columnValues },
  );
}

export async function saveMondayConfig(config: MondayConfig): Promise<void> {
  const connection = await getIntegrations().readConnection("monday");
  if (!connection) throw new Error("Monday.com is not connected.");
  await writeConnection({ ...connection, config: { ...config }, updatedAt: new Date().toISOString() });
}

async function mondayQuery<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  const session = await currentAccess("monday", refreshMonday);
  const response = await providerFetch("https://api.monday.com/v2", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.access}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, variables }),
  });
  const body = await response.json() as { data?: T; errors?: { message?: string }[] };
  if (!response.ok || body.errors?.length) {
    throw new Error(body.errors?.[0]?.message || "Monday could not be updated.");
  }
  return body.data as T;
}

async function refreshMonday(refreshToken: string): Promise<{ access: string; refresh: string; expiresAt: string }> {
  const response = await providerFetch("https://auth.monday.com/oauth_ms/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "refresh_token",
      client_id: process.env.MONDAY_CLIENT_ID ?? "",
      client_secret: process.env.MONDAY_CLIENT_SECRET ?? "",
      refresh_token: refreshToken,
    }),
  });
  const body = await response.json() as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown; error_description?: unknown };
  return tokenPair(body, refreshToken);
}
