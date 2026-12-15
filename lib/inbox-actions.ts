"use server";

import type { InboxFile } from "@/components/inbox/inbox-state";
import { effectiveAccess, withoutFileDetails } from "@/lib/access";
import { requireProfile } from "@/lib/auth";
import { inboxFiles } from "@/lib/inbox-files";
import { getStore } from "@/lib/store";
import type { Message } from "@/lib/types";

export async function loadInboxThread(conversationId: string): Promise<{ messages: Message[]; files: InboxFile[] } | null> {
  const staff = await requireProfile("staff");
  const store = getStore();
  const conversation = await store.getConversation(conversationId);
  if (!conversation) return null;
  const access = effectiveAccess(staff);
  const [all, documents] = await Promise.all([
    store.listMessages(conversation.profileId),
    access.documents ? store.listDocuments(conversation.profileId) : Promise.resolve([]),
  ]);
  const messages = withoutFileDetails(
    all.filter((message) => message.conversationId === conversationId).sort((left, right) => left.createdAt.localeCompare(right.createdAt)),
    access,
  );
  return { messages, files: inboxFiles(documents, messages) };
}
