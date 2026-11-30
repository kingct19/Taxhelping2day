import { FileIcon } from "lucide-react";
import { PresenceAvatar } from "@/components/inbox/presence-avatar";
import type { Message, MessageAttachment, MessageDelivery } from "@/lib/types";
import { initials } from "@/lib/inbox-view";
import { cn } from "@/lib/utils";

const deliveryLabel: Record<MessageDelivery, string> = {
  sent: "Sent",
  seen: "Seen",
  "not-seen": "Not seen",
};

function uploadedName(body: string): string | null {
  const match = /^Uploaded (.+) for review\.$/.exec(body);
  return match?.[1] ?? null;
}

function previewSrc(url: string): string {
  if (!url.includes("/files/documents/") || url.includes("preview=1")) return url;
  return `${url}${url.includes("?") ? "&" : "?"}preview=1`;
}

function eventFile(message: Message): { name: string; url: string; image: boolean } | null {
  const attachment = message.attachments.find((item) => item.documentId && item.documentId === message.documentId) ?? message.attachments[0];
  const id = message.documentId ?? attachment?.documentId ?? null;
  const name = attachment?.name || uploadedName(message.body);
  if (!id || !name) return null;
  const image = attachment?.type === "image" || /\.(png|jpe?g|gif|webp|heic|heif)$/i.test(name);
  return { name, url: `/files/documents/${id}${image ? "?preview=1" : ""}`, image };
}

function messageWhen(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function MessageImage({ name, url }: { name: string; url: string }) {
  const src = previewSrc(url);
  return (
    <a href={src} target="_blank" rel="noopener noreferrer" className="grid w-52 overflow-hidden rounded-xl border bg-muted">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={name} className="h-36 w-full object-contain" />
      <span className="truncate border-t bg-card px-2.5 py-1.5 text-[11px]">{name}</span>
    </a>
  );
}

function Attachments({ attachments, own }: { attachments: MessageAttachment[]; own: boolean }) {
  const images = attachments.filter((item) => item.type === "image");
  const files = attachments.filter((item) => item.type === "file");
  return (
    <div className={cn("flex flex-col gap-2", own ? "items-end self-end" : "items-start self-start")}>
      {images.map((image) => (
        <MessageImage key={image.id} name={image.name} url={image.url} />
      ))}
      {files.map((file) => (
        <a key={file.id} href={file.url} className="flex w-64 items-center gap-3 rounded-xl border bg-card px-3 py-2.5 hover:bg-muted/50">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted">
            <FileIcon className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-xs font-medium">{file.name}</span>
            <span className="block text-[11px] text-muted-foreground">{file.size}</span>
          </span>
        </a>
      ))}
    </div>
  );
}

export function MessageBubble({
  message,
  authorName,
  authorAvatar = null,
  viewer = "staff",
}: {
  message: Message;
  authorName: string;
  authorAvatar?: string | null;
  viewer?: "staff" | "client";
}) {
  if (message.kind === "note" && viewer === "client") return null;
  if (message.kind === "event") {
    const file = eventFile(message);
    if (file?.image) {
      const own = message.authorRole === viewer;
      return (
        <div className={cn("flex items-end gap-2", own ? "flex-row-reverse" : "flex-row")}>
          <PresenceAvatar name={authorName} initials={initials(authorName, authorName)} src={authorAvatar} />
          <div className={cn("flex max-w-[85%] flex-col gap-1", own ? "items-end" : "items-start")}>
            <MessageImage name={file.name} url={file.url} />
            <p className="px-1 text-[11px] text-muted-foreground">{messageWhen(message.createdAt)}</p>
          </div>
        </div>
      );
    }
    return (
      <div className="grid justify-items-center gap-2">
        <p className="text-center text-xs text-muted-foreground">{message.body}</p>
        {file ? (
          <a href={file.url} className="flex w-64 items-center gap-3 rounded-xl border bg-card px-3 py-2.5 hover:bg-muted/50">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted">
              <FileIcon className="size-4" />
            </span>
            <span className="min-w-0 truncate text-xs font-medium">{file.name}</span>
          </a>
        ) : null}
      </div>
    );
  }
  const own = message.authorRole === viewer && message.kind === "message";
  const note = message.kind === "note";
  const when = messageWhen(message.createdAt);
  const showReceipt = viewer === "staff" || own;
  const suffix = showReceipt && message.delivery ? deliveryLabel[message.delivery] : "";
  const attachments = message.attachments ?? [];

  return (
    <div className={cn("flex items-end gap-2", own || (note && message.authorRole === "staff") ? "flex-row-reverse" : "flex-row")}>
      <PresenceAvatar name={authorName} initials={initials(authorName, authorName)} src={authorAvatar} />
      <div className={cn("flex max-w-[85%] flex-col gap-1", own || (note && message.authorRole === "staff") ? "items-end" : "items-start")}>
        {attachments.length > 0 ? <Attachments attachments={attachments} own={own || message.authorRole === "staff"} /> : null}
        {note ? (
          <div className="w-fit rounded-xl border border-amber-400/40 bg-amber-50 px-3 py-2 dark:bg-amber-500/10">
            <p className="text-xs font-medium">
              {authorName} <span className="text-muted-foreground">· Internal note</span>
            </p>
            <p className="mt-1 text-sm whitespace-pre-wrap">{message.body}</p>
          </div>
        ) : (
          <div className={cn("w-fit rounded-2xl px-3.5 py-2.5 text-sm", own ? "rounded-br-sm bg-blue-600 text-white dark:bg-blue-500" : "rounded-bl-sm bg-zinc-100 text-foreground dark:bg-muted")}>
            <p className="whitespace-pre-wrap">{message.body}</p>
          </div>
        )}
        <p className="px-1 text-[11px] text-muted-foreground">
          {when}
          {suffix ? ` · ${suffix}` : ""}
        </p>
      </div>
    </div>
  );
}
