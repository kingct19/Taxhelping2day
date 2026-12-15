"use client";

import { useActionState, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import type { FormResult } from "@/lib/types";

export function ActionForm({
  action,
  className,
  children,
}: {
  action: (data: FormData) => Promise<FormResult>;
  className?: string;
  children: ReactNode;
}) {
  const [state, formAction] = useActionState(async (_state: FormResult, data: FormData) => action(data), { error: null });
  return (
    <form action={formAction} className={className}>
      {children}
      {state.error ? <p role="alert" className="text-sm text-destructive">{state.error}</p> : null}
      {state.notice && !state.error ? <p role="status" className="text-sm text-muted-foreground">{state.notice}</p> : null}
    </form>
  );
}

export function SubmitButton({
  pendingLabel,
  children,
  disabled,
  ...props
}: Omit<ComponentProps<typeof Button>, "type"> & { pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <Button {...props} type="submit" disabled={disabled || pending} aria-busy={pending || undefined}>
      {pending ? pendingLabel : children}
    </Button>
  );
}
