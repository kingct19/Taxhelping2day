"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { DataFormFields } from "@/components/portal/data-form-fields";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { saveReturnData, type DataFormSaveState } from "@/lib/actions";
import { filingStatusLabel, type ClientIntake } from "@/lib/client-intake";
import { dataWizardTitle, type DataWizardStep } from "@/lib/data-wizard";

const initialState: DataFormSaveState = { error: null };

export function DataWizard({
  returnId,
  steps,
  intake,
  returning,
  individual,
  name,
  phone,
  address,
  city,
  state,
  zip,
  spouseName,
  taxIdLast4,
  taxIdLabel,
  summary,
}: {
  returnId: string;
  steps: DataWizardStep[];
  intake: ClientIntake;
  returning: boolean;
  individual: boolean;
  name: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  spouseName: string;
  taxIdLast4: string | null;
  taxIdLabel: string;
  summary: string[];
}) {
  const [step, setStep] = useState(0);
  const [formState, formAction, pending] = useActionState(saveReturnData, initialState);
  const current = steps[step] ?? steps[0];
  const last = step >= steps.length - 1;

  return (
    <form action={formAction} className="grid gap-6">
      <input type="hidden" name="returnId" value={returnId} />
      <ol className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {steps.map((id, index) => (
          <li key={id} className={index === step ? "font-medium" : "text-muted-foreground"}>
            {index + 1}. {dataWizardTitle(id)}
          </li>
        ))}
      </ol>
      {formState.error ? <p role="alert" className="text-sm text-destructive">{formState.error}</p> : null}
      <p className="text-sm text-muted-foreground">
        {returning || intake.dob || intake.filingStatus || intake.legalName
          ? "Answers already on file are filled in. Change only what is different for this return."
          : "These answers are saved on this return. A number left blank keeps the last four digits already on file."}
      </p>
      {steps.map((id, index) => (
        <div key={id} hidden={index !== step} className="grid gap-6">
          {id === "you" ? (
            <FieldSet className="rounded-lg border border-border px-3 py-3">
              <FieldLegend>Contact</FieldLegend>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="name">Legal name</FieldLabel>
                  <Input id="name" name="name" defaultValue={name} required autoComplete="name" />
                </Field>
                <Field>
                  <FieldLabel htmlFor="phone">Phone</FieldLabel>
                  <Input id="phone" name="phone" defaultValue={phone} required autoComplete="tel" inputMode="tel" />
                </Field>
                <Field>
                  <FieldLabel htmlFor="address">Street address</FieldLabel>
                  <Input id="address" name="address" defaultValue={address} required autoComplete="street-address" />
                </Field>
                <div className="grid gap-5 sm:grid-cols-3">
                  <Field>
                    <FieldLabel htmlFor="city">City</FieldLabel>
                    <Input id="city" name="city" defaultValue={city} autoComplete="address-level2" />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="state">State</FieldLabel>
                    <Input id="state" name="state" defaultValue={state} maxLength={2} autoComplete="address-level1" />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="zip">ZIP</FieldLabel>
                    <Input id="zip" name="zip" defaultValue={zip} autoComplete="postal-code" inputMode="numeric" />
                  </Field>
                </div>
                <Field>
                  <FieldLabel htmlFor="taxId">{taxIdLabel}</FieldLabel>
                  <Input id="taxId" name="taxId" inputMode="numeric" autoComplete="off" placeholder={taxIdLast4 ? `On file, ending ${taxIdLast4}` : ""} />
                  <FieldDescription>Stored encrypted. Leave blank to keep the number already on file.</FieldDescription>
                </Field>
              </FieldGroup>
            </FieldSet>
          ) : null}
          {id === "you" && individual ? <DataFormFields intake={intake} parts={["taxpayer"]} /> : null}
          {id === "household" ? (
            <FieldSet className="rounded-lg border border-border px-3 py-3">
              <FieldLegend>Spouse name</FieldLegend>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="spouseName">Spouse name</FieldLabel>
                  <Input id="spouseName" name="spouseName" defaultValue={spouseName} autoComplete="off" />
                  <FieldDescription>Required for married filing jointly. Leave blank if you are not filing with a spouse.</FieldDescription>
                </Field>
              </FieldGroup>
            </FieldSet>
          ) : null}
          {id === "household" ? <DataFormFields intake={intake} parts={["spouse", "dependents"]} /> : null}
          {id === "year" ? <DataFormFields intake={intake} parts={["questions"]} /> : null}
          {id === "changes" ? <DataFormFields intake={intake} parts={["changes"]} /> : null}
          {id === "business" ? <DataFormFields intake={intake} parts={["business", "owners"]} /> : null}
          {id === "review" ? (
            <FieldSet className="rounded-lg border border-border px-3 py-3">
              <FieldLegend>Save this return</FieldLegend>
              <FieldDescription>
                {intake.filingStatus ? `Filing status on file: ${filingStatusLabel(intake.filingStatus)}. ` : ""}
                Use Back to change an answer, then save. This writes the data form for this return only.
              </FieldDescription>
              <ul className="grid gap-1 text-sm">
                {summary.map((line) => <li key={line}>{line}</li>)}
              </ul>
            </FieldSet>
          ) : null}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        {step > 0 ? <Button type="button" variant="outline" onClick={() => setStep((value) => Math.max(0, value - 1))}>Back</Button> : null}
        {last ? (
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save data form"}</Button>
        ) : (
          <Button type="button" onClick={() => setStep((value) => Math.min(steps.length - 1, value + 1))}>Next</Button>
        )}
        <Button nativeButton={false} variant="ghost" render={<Link href={`/portal/documents?return=${returnId}`} />}>Cancel</Button>
      </div>
      {current ? <p className="sr-only">Step {step + 1} of {steps.length}: {dataWizardTitle(current)}</p> : null}
    </form>
  );
}
