"use client";

import { useActionState, useState } from "react";
import { saveProfile, type ProfileSaveState } from "@/lib/actions";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { filingTypesOf, taxFormFor, taxpayerTypeLabel, taxpayerTypes, type Profile } from "@/lib/types";

const builtinOptions = taxpayerTypes.map((id) => ({ id, label: taxpayerTypeLabel(id), form: taxFormFor(id) }));

const initialState: ProfileSaveState = { error: null };

export function ProfileForm({ profile, options = builtinOptions }: { profile: Profile; options?: { id: string; label: string; form: string }[] }) {
  const order = options.map((option) => option.id);
  const starting = profile.filingTypes?.length ? filingTypesOf(profile) : [profile.taxpayerType];
  const [filingTypes, setFilingTypes] = useState<string[]>(order.filter((id) => starting.includes(id)));
  const [state, formAction, pending] = useActionState(saveProfile, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-6">
      {filingTypes.map((type) => <input key={type} type="hidden" name="taxpayerType" value={type} />)}
      {state.error ? <p role="alert" className="text-sm text-destructive">{state.error}</p> : null}
      <FieldSet className="rounded-lg border border-border px-3 py-3">
        <FieldLegend>Account</FieldLegend>
        <FieldGroup>
          <Field>
            <FieldLabel>Who we are helping</FieldLabel>
            <div className="grid gap-2">
              {options.map((option) => (
                <label key={option.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={filingTypes.includes(option.id)}
                    onChange={(event) => {
                      setFilingTypes((current) => event.target.checked
                        ? order.filter((item) => item === option.id || current.includes(item))
                        : current.filter((item) => item !== option.id));
                    }}
                  />
                  {option.label} · Form {option.form}
                </label>
              ))}
            </div>
            <FieldDescription>Select every return we are preparing. A job and a business can both be checked. Name, address, and taxpayer ID are edited in the data form.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel>Email</FieldLabel>
            <p className="text-sm">{profile.email}</p>
            <FieldDescription>Sign-in email. Contact the firm if this needs to change.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="taxYears">Tax years</FieldLabel>
            <Input id="taxYears" name="taxYears" defaultValue={profile.taxYears} placeholder="2024, 2025" />
          </Field>
        </FieldGroup>
      </FieldSet>
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save profile"}</Button>
      {pending ? <p className="text-sm text-muted-foreground">Saving your details…</p> : null}
    </form>
  );
}
