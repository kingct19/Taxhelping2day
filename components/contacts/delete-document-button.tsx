"use client";

import { useState, useTransition } from "react";
import { deleteClientDocument } from "@/lib/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export function DeleteDocumentButton({ profileId, documentId, name }: { profileId: string; documentId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const result = await deleteClientDocument(profileId, documentId);
      if (result.error) {
        setError(result.error);
        return;
      }
      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) setError(""); }}>
      <DialogTrigger render={<Button type="button" variant="ghost" size="sm" aria-label={`Delete ${name}`} />}>Delete</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete this file</DialogTitle>
          <DialogDescription>
            {name} is removed from storage for the firm and the client. The activity log keeps a note that it was deleted. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <DialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>Keep it</Button>
          <Button type="button" variant="destructive" size="sm" disabled={pending} onClick={confirm}>{pending ? "Deleting…" : "Delete file"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
