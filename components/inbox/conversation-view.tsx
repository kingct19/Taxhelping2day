"use client";

import { useEffect, useRef } from "react";
import { ConversationHeader } from "@/components/inbox/conversation-header";
import { InboxEmpty } from "@/components/inbox/inbox-empty";
import { MessageBubble } from "@/components/inbox/message-bubble";
import { ReplyComposer } from "@/components/inbox/reply-composer";
import { messageCountOf, type InboxConversation, type InboxPerson } from "@/components/inbox/inbox-state";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { SavedReply } from "@/lib/saved-replies";
import type { ConversationPatch } from "@/lib/types";

export function ConversationView({
  conversation,
  currentUserId,
  teammates,
  savedReplies,
  taskHref,
  onBack,
  onToggleDetails,
  onPatch,
}: {
  conversation: InboxConversation | null;
  currentUserId: string;
  teammates: InboxPerson[];
  savedReplies: SavedReply[];
  taskHref: string;
  onBack: () => void;
  onToggleDetails: () => void;
  onPatch: (patch: ConversationPatch) => void;
}) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const count = conversation?.messages.length ?? 0;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [conversation?.id, count]);

  if (!conversation) return <InboxEmpty />;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
      <ConversationHeader
        conversation={conversation}
        currentUserId={currentUserId}
        taskHref={taskHref}
        onBack={onBack}
        onToggleDetails={onToggleDetails}
        onPatch={onPatch}
      />
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-4 p-4">
          {conversation.loaded === false && messageCountOf(conversation) > conversation.messages.length ? <p className="text-center text-sm text-muted-foreground" aria-live="polite">Loading earlier messages…</p> : null}
          {conversation.messages.map((message) => {
            const teammate = teammates.find((person) => person.id === message.authorId);
            const authorName = message.authorRole === "client" ? conversation.contactName || conversation.contactEmail : teammate?.name || teammate?.email || "Staff";
            const authorAvatar = message.authorRole === "client" ? conversation.contactAvatar : teammate?.avatar ?? null;
            return <MessageBubble key={message.id} message={message} authorName={authorName} authorAvatar={authorAvatar} />;
          })}
          <div ref={bottomRef} />
        </div>
      </ScrollArea>
      <ReplyComposer key={conversation.id} conversationId={conversation.id} suggestions={conversation.suggestions} savedReplies={savedReplies} />
    </div>
  );
}
