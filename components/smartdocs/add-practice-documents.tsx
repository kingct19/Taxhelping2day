"use client";

import { useActionState } from "react";
import { publishPracticeDocuments } from "@/lib/signing-actions";
import { Button } from "@/components/ui/button";

export function AddPracticeDocuments({ missing }: { missing: number }) {
  const [state, action, pending] = useActionState(
    async (): Promise<{ error: string | null }> => publishPracticeDocuments(),
    { error: null },
  );
  if (missing === 0) return null;
  return (
    <form action={action} className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
      <p className="text-sm">
        {state.error ? <span role="alert" className="text-destructive">{state.error}</span> : `${missing} ${missing === 1 ? "document is" : "documents are"} not in DocuSeal yet. Adding them places the client and firm signature fields.`}
      </p>
      <Button type="submit" disabled={pending}>{pending ? "Adding" : "Add to DocuSeal"}</Button>
    </form>
  );
}
