"use client";

import { PlusIcon } from "lucide-react";
import { useState } from "react";
import { inviteClient } from "@/lib/actions";
import { SubmitButton } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function NewContactDialog({ description }: { description: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setError("");
      }}
    >
      <DialogTrigger render={<Button size="lg" />}>
        <PlusIcon />
        <span className="max-sm:hidden">Invite client</span>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite client</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          action={async (formData) => {
            const result = await inviteClient(formData);
            if (result.error) {
              setError(result.error);
              return;
            }
            setError("");
            setOpen(false);
          }}
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="name">Name</FieldLabel>
              <Input id="name" name="name" />
            </Field>
            <Field>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <Input id="email" name="email" type="email" required />
            </Field>
          </FieldGroup>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <SubmitButton pendingLabel="Sending…">Send invite</SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}
