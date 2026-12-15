"use client";

import { useState, useTransition } from "react";
import { setContactArchived } from "@/lib/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export function ArchiveContactButton({ profileId, archived }: { profileId: string; archived: boolean }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const result = await setContactArchived(profileId, !archived);
      if (result.error) {
        setError(result.error);
        return;
      }
      setError("");
      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) setError(""); }}>
      <DialogTrigger render={<Button type="button" variant="outline" size="sm" />}>{archived ? "Restore client" : "Archive client"}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{archived ? "Restore this client" : "Archive this client"}</DialogTitle>
          <DialogDescription>
            {archived
              ? "The client moves back to the active contact list."
              : "The client moves to Archived and leaves the active contact list. Nothing is deleted, and you can restore them later."}
          </DialogDescription>
        </DialogHeader>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <DialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="button" size="sm" variant={archived ? "default" : "destructive"} disabled={pending} onClick={confirm}>
            {pending ? "Saving…" : archived ? "Restore" : "Archive"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
