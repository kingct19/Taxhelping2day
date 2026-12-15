import type { InboxFile } from "@/components/inbox/inbox-state";
import type { DocumentRecord, Message } from "@/lib/types";

export function inboxFiles(documents: DocumentRecord[], messages: Message[]): InboxFile[] {
  const files = new Map<string, InboxFile>();
  for (const document of documents) {
    files.set(document.id, {
      id: document.id,
      name: document.filename,
      url: `/files/documents/${document.id}`,
      size: "On file",
      kind: document.contentType.startsWith("image/") ? "image" : "file",
    });
  }
  for (const message of messages) {
    for (const attachment of message.attachments ?? []) {
      files.set(attachment.id, {
        id: attachment.id,
        name: attachment.name,
        url: attachment.url,
        size: attachment.size || "On file",
        kind: attachment.type,
      });
    }
  }
  return [...files.values()];
}
