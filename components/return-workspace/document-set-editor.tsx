"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { changeDocumentSet } from "@/lib/actions";
import type { DocumentSetRow } from "@/lib/season";
import { documentKindLabel, documentKinds, type FormResult } from "@/lib/types";

function rowNote(row: DocumentSetRow): string {
  switch (row.origin) {
    case "standard":
      return row.required ? "Required" : "Optional";
    case "added":
      return row.required ? "Added for this client · Required" : "Added for this client · Optional";
    case "removed":
      return "Removed for this client";
    default: {
      const exhaustive: never = row.origin;
      return exhaustive;
    }
  }
}

export function DocumentSetEditor({ returnId, revision, rows }: { returnId: string; revision: number; rows: DocumentSetRow[] }) {
  const [state, action, pending] = useActionState(
    async (_state: FormResult, data: FormData) => changeDocumentSet(returnId, revision, data),
    { error: null },
  );
  return (
    <section className="grid gap-3 rounded-lg border px-3 py-3 text-sm">
      <div>
        <h2 className="font-medium">Documents for this client</h2>
        <p className="text-muted-foreground">Add or remove documents from this client&apos;s standard list. Changes apply to this file only.</p>
      </div>
      {state.error ? <p role="alert" className="text-destructive">{state.error}</p> : null}
      <ul className="grid gap-1">
        {rows.map((row) => (
          <li key={row.title} className="flex flex-wrap items-center justify-between gap-2 border-b py-1 last:border-b-0">
            <span className={row.origin === "removed" ? "text-muted-foreground line-through" : undefined}>{row.title}</span>
            <span className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">{rowNote(row)}</span>
              <form action={action}>
                <input type="hidden" name="title" value={row.title} />
                <input type="hidden" name="change" value={row.origin === "removed" ? "restore" : "remove"} />
                <Button type="submit" variant="ghost" size="sm" disabled={pending}>{row.origin === "removed" ? "Restore" : "Remove"}</Button>
              </form>
            </span>
          </li>
        ))}
      </ul>
      <form action={action} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto_auto] sm:items-end">
        <input type="hidden" name="change" value="add" />
        <label className="grid gap-1">
          Document
          <Input name="title" maxLength={120} required placeholder="Lease agreement" />
        </label>
        <label className="grid gap-1">
          Note for the client
          <Input name="detail" maxLength={500} placeholder="Optional" />
        </label>
        <label className="grid gap-1">
          Type
          <select name="kind" defaultValue="other" className="h-9 rounded-lg border border-input bg-white px-2">
            {documentKinds.map((kind) => <option key={kind} value={kind}>{documentKindLabel(kind)}</option>)}
          </select>
        </label>
        <label className="flex h-9 items-center gap-2"><input type="checkbox" name="required" value="yes" defaultChecked /> Required</label>
        <Button type="submit" size="sm" disabled={pending}>Add</Button>
      </form>
    </section>
  );
}
