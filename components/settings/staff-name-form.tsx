"use client";

import { useActionState } from "react";
import { saveStaffName } from "@/lib/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const initialState = { error: null };

export function StaffNameForm({ name }: { name: string }) {
  const [state, action, pending] = useActionState(saveStaffName, initialState);

  return (
    <form action={action} className="flex flex-col gap-2">
      <Label htmlFor="profile-name">Name</Label>
      <Input id="profile-name" name="name" defaultValue={name} required maxLength={120} autoComplete="name" />
      {state.error ? <p role="alert" className="text-xs text-destructive">{state.error}</p> : null}
      <Button type="submit" size="sm" className="w-fit" disabled={pending}>{pending ? "Saving…" : "Save name"}</Button>
    </form>
  );
}
