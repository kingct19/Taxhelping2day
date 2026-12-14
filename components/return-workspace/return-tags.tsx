"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon, XIcon } from "lucide-react";
import { addReturnTagAction, createReturnTagAction, removeReturnTagAction } from "@/lib/automation-actions";
import type { FirmTag } from "@/lib/automations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function ReturnTags({ returnId, applied, catalog }: { returnId: string; applied: FirmTag[]; catalog: FirmTag[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const available = catalog.filter((tag) => !applied.some((item) => item.id === tag.id));

  function finish(result: { error: string | null }) {
    setError(result.error);
    if (result.error) return;
    setName("");
    setOpen(false);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger render={<Button type="button" size="icon-sm" variant="outline" aria-label="Add a tag" disabled={pending} />}>
            <PlusIcon />
          </PopoverTrigger>
          <PopoverContent align="end" className="w-64 gap-2">
            <p className="px-1 text-sm font-medium">Add a tag</p>
            {available.length > 0 ? (
              <div className="grid max-h-40 gap-0.5 overflow-auto">
                {available.map((tag) => (
                  <button
                    key={tag.id}
                    type="button"
                    className="rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                    disabled={pending}
                    onClick={() => {
                      startTransition(async () => {
                        finish(await addReturnTagAction(returnId, tag.id));
                      });
                    }}
                  >
                    {tag.name}
                  </button>
                ))}
              </div>
            ) : (
              <p className="px-1 text-xs text-muted-foreground">No saved tags left to add. Create one below.</p>
            )}
            <form
              className="flex items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const next = name.trim();
                if (!next) return;
                startTransition(async () => {
                  finish(await createReturnTagAction(returnId, next));
                });
              }}
            >
              <Input value={name} maxLength={40} placeholder="New tag" aria-label="New tag" onChange={(event) => setName(event.target.value)} />
              <Button type="submit" size="sm" disabled={pending || name.trim().length === 0}>Add</Button>
            </form>
          </PopoverContent>
        </Popover>
        {applied.map((tag) => (
          <span key={tag.id} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs">
            {tag.name}
            <button
              type="button"
              aria-label={`Remove ${tag.name}`}
              disabled={pending}
              onClick={() => {
                startTransition(async () => {
                  const result = await removeReturnTagAction(returnId, tag.id);
                  setError(result.error);
                  if (!result.error) router.refresh();
                });
              }}
            >
              <XIcon className="size-3" />
            </button>
          </span>
        ))}
      {error ? <p className="basis-full text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
