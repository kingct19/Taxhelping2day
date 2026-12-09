"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { saveRepresentativeSignature } from "@/lib/actions";
import { SignaturePad } from "@/components/signature-pad";
import { Button } from "@/components/ui/button";

export function RepresentativeSignatureForm({ saved, defaultName = "" }: { saved: boolean; defaultName?: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(
    async (_state: { error: string | null; saved: boolean }, formData: FormData) => saveRepresentativeSignature(formData),
    { error: null, saved: false },
  );
  useEffect(() => {
    if (state.saved) router.refresh();
  }, [router, state.saved]);
  return (
    <form action={action} className="grid gap-3">
      {saved ? <p className="text-sm">A representative signature is on file. A new drawing or typed name replaces it.</p> : null}
      {state.error ? <p role="alert" className="text-sm text-destructive">{state.error}</p> : null}
      <SignaturePad allowType defaultName={defaultName} />
      <Button type="submit" className="w-fit" disabled={pending}>{pending ? "Saving…" : "Save signature"}</Button>
    </form>
  );
}
