"use client";

import { useActionState, useEffect, useState } from "react";
import { SubmitButton } from "@/components/action-form";
import type { FormResult } from "@/lib/types";

export const bulkFormId = "bulk-returns";

const selectStyle = "h-8 rounded-lg border border-input bg-transparent px-2 text-sm";

function boxes(): HTMLInputElement[] {
  return Array.from(document.querySelectorAll<HTMLInputElement>(`input[type="checkbox"][form="${bulkFormId}"][name="returnId"]`));
}

export function BulkSelectAll() {
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    function sync() {
      const all = boxes();
      setChecked(all.length > 0 && all.every((box) => box.checked));
    }
    document.addEventListener("change", sync);
    return () => document.removeEventListener("change", sync);
  }, []);

  return (
    <input
      type="checkbox"
      aria-label="Select every return on this page"
      className="size-4 accent-primary"
      checked={checked}
      onChange={(event) => {
        for (const box of boxes()) box.checked = event.target.checked;
        setChecked(event.target.checked);
        document.dispatchEvent(new Event("bulk-select"));
      }}
    />
  );
}

export function BulkBar({
  action,
  teammates,
  tags,
}: {
  action: (data: FormData) => Promise<FormResult>;
  teammates: { id: string; name: string }[];
  tags: { id: string; name: string }[];
}) {
  const [count, setCount] = useState(0);
  const [state, formAction] = useActionState(async (_state: FormResult, data: FormData) => {
    const result = await action(data);
    if (!result.error) {
      for (const box of boxes()) box.checked = false;
      setCount(0);
    }
    return result;
  }, { error: null });

  useEffect(() => {
    function sync() {
      setCount(boxes().filter((box) => box.checked).length);
    }
    document.addEventListener("change", sync);
    document.addEventListener("bulk-select", sync);
    return () => {
      document.removeEventListener("change", sync);
      document.removeEventListener("bulk-select", sync);
    };
  }, []);

  return (
    <form id={bulkFormId} action={formAction} className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed px-3 py-2">
      <p className="text-sm text-muted-foreground">{count ? `${count} selected` : "Tick returns to change several at once."}</p>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Preparer</span>
        <select name="owner" className={selectStyle} defaultValue="" disabled={!count}>
          <option value="">Unassigned</option>
          {teammates.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select>
      </label>
      <SubmitButton name="intent" value="assign" size="sm" variant="outline" disabled={!count} pendingLabel="Saving…">Assign</SubmitButton>
      {tags.length ? (
        <>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Tag</span>
            <select name="tagId" className={selectStyle} defaultValue={tags[0].id} disabled={!count}>
              {tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
            </select>
          </label>
          <SubmitButton name="intent" value="tag" size="sm" variant="outline" disabled={!count} pendingLabel="Saving…">Add tag</SubmitButton>
        </>
      ) : null}
      {state.error ? <p role="alert" className="w-full text-sm text-destructive">{state.error}</p> : null}
      {state.notice && !state.error ? <p role="status" className="w-full text-sm text-muted-foreground">{state.notice}</p> : null}
    </form>
  );
}
