export type SavedReply = { id: string; title: string; body: string };

export const maxSavedReplies = 50;

export function defaultSavedReplies(): SavedReply[] {
  return [
    { id: "greeting", title: "Greeting", body: "Hi — thanks for writing. I am looking at your file now." },
    { id: "documents", title: "Ask for documents", body: "Could you send the documents still open on this file? A photo or a PDF is fine." },
    { id: "closing", title: "Closing", body: "Thanks. I will close this for now — reply here if you need anything else." },
  ];
}

export function parseSavedReplies(value: unknown): SavedReply[] | null {
  if (!Array.isArray(value)) return null;
  const replies: SavedReply[] = [];
  const seen = new Set<string>();
  for (const item of value.slice(0, maxSavedReplies)) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id.trim().slice(0, 64) : "";
    const title = typeof row.title === "string" ? row.title.trim().slice(0, 80) : "";
    const body = typeof row.body === "string" ? row.body.trim().slice(0, 4000) : "";
    if (!id || !title || !body || seen.has(id)) continue;
    seen.add(id);
    replies.push({ id, title, body });
  }
  return replies;
}
