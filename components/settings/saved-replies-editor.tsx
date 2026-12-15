"use client";

import { useState, useTransition } from "react";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { saveSavedRepliesAction } from "@/lib/saved-reply-actions";
import { maxSavedReplies, type SavedReply } from "@/lib/saved-replies";

export function SavedRepliesEditor({ replies: initial, canEdit }: { replies: SavedReply[]; canEdit: boolean }) {
  const [replies, setReplies] = useState(initial);
  const [baseline, setBaseline] = useState(initial);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = JSON.stringify(replies) !== JSON.stringify(baseline);

  function patch(id: string, change: Partial<SavedReply>) {
    setNotice(null);
    setError(null);
    setReplies((current) => current.map((reply) => (reply.id === id ? { ...reply, ...change } : reply)));
  }

  function save() {
    if (replies.some((reply) => !reply.title.trim() || !reply.body.trim())) {
      setError("Every saved reply needs a title and a message.");
      return;
    }
    startTransition(async () => {
      const result = await saveSavedRepliesAction(replies);
      setError(result.error);
      if (result.error) return;
      setBaseline(replies);
      setNotice("Saved. The team sees these in the inbox reply box.");
    });
  }

  return (
    <SettingsSection
      title="Inbox replies"
      description="Short messages the team can drop into a reply from the inbox."
      footer={canEdit ? (
        <div className="flex w-full flex-wrap items-center justify-end gap-3">
          {error ? <p role="alert" className="mr-auto text-sm text-destructive">{error}</p> : null}
          {!error && notice ? <p className="mr-auto text-sm text-muted-foreground">{notice}</p> : null}
          <Button
            type="button"
            variant="outline"
            disabled={pending || replies.length >= maxSavedReplies}
            onClick={() => {
              setNotice(null);
              setReplies((current) => [...current, { id: crypto.randomUUID(), title: "", body: "" }]);
            }}
          >
            Add reply
          </Button>
          <Button type="button" onClick={save} disabled={pending || !dirty}>{pending ? "Saving" : "Save replies"}</Button>
        </div>
      ) : undefined}
    >
      {replies.length === 0 ? <p className="text-sm text-muted-foreground">No saved replies yet.</p> : null}
      <ul className="flex flex-col gap-3">
        {replies.map((reply) => (
          <li key={reply.id} className="grid gap-2 rounded-lg border p-3">
            <div className="flex items-center gap-2">
              <Input
                aria-label="Reply title"
                placeholder="Title"
                value={reply.title}
                maxLength={80}
                disabled={!canEdit}
                onChange={(event) => patch(reply.id, { title: event.target.value })}
              />
              {canEdit ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove ${reply.title || "reply"}`}
                  onClick={() => {
                    setNotice(null);
                    setReplies((current) => current.filter((item) => item.id !== reply.id));
                  }}
                >
                  Remove
                </Button>
              ) : null}
            </div>
            <Textarea
              aria-label={`${reply.title || "Reply"} message`}
              placeholder="Message"
              value={reply.body}
              maxLength={4000}
              rows={3}
              disabled={!canEdit}
              onChange={(event) => patch(reply.id, { body: event.target.value })}
            />
          </li>
        ))}
      </ul>
    </SettingsSection>
  );
}
