"use client";

import Link from "next/link";
import { useActionState, useRef, useState, type FormEvent } from "react";
import { DataFormFields } from "@/components/portal/data-form-fields";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { type DataFormSaveState } from "@/lib/actions";
import { filingStatusLabel, type ClientIntake } from "@/lib/client-intake";
import { dataWizardTitle, type DataWizardStep } from "@/lib/data-wizard";

const initialState: DataFormSaveState = { error: null };

export function DataWizard({
  action,
  returnId = null,
  cancelHref = null,
  steps,
  intake,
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
  intro,
  reviewTitle,
  reviewDetail,
}: {
  action: (state: DataFormSaveState, formData: FormData) => Promise<DataFormSaveState>;
  returnId?: string | null;
  cancelHref?: string | null;
  steps: DataWizardStep[];
  intake: ClientIntake;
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
  intro: string;
  reviewTitle: string;
  reviewDetail: string;
}) {
  const [step, setStep] = useState(0);
  const [formState, formAction, pending] = useActionState(action, initialState);
  const current = steps[step] ?? steps[0];
  const last = step >= steps.length - 1;
  const panels = useRef<(HTMLDivElement | null)[]>([]);
  const [stepError, setStepError] = useState("");

  function next() {
    const invalid = panels.current[step]?.querySelector<HTMLInputElement>(":invalid");
    if (invalid) {
      invalid.reportValidity();
      return;
    }
    setStepError("");
    setStep((value) => Math.min(steps.length - 1, value + 1));
  }

  function back() {
    setStepError("");
    setStep((value) => Math.max(0, value - 1));
  }

  function jumpToInvalid(event: FormEvent<HTMLFormElement>) {
    const index = panels.current.findIndex((panel) => panel?.contains(event.target as Node));
    if (index < 0 || index === step) return;
    setStep(index);
    setStepError(`Finish the ${dataWizardTitle(steps[index])} step before saving.`);
  }

  return (
    <form action={formAction} onInvalidCapture={jumpToInvalid} className="grid gap-6">
      {returnId ? <input type="hidden" name="returnId" value={returnId} /> : null}
      <ol className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {steps.map((id, index) => (
          <li key={id} className={index === step ? "font-medium" : "text-muted-foreground"}>
            {index + 1}. {dataWizardTitle(id)}
          </li>
        ))}
      </ol>
      {stepError || formState.error ? <p role="alert" className="text-sm text-destructive">{stepError || formState.error}</p> : null}
      <p className="text-sm text-muted-foreground">{intro}</p>
      {steps.map((id, index) => (
        <div key={id} ref={(node) => { panels.current[index] = node; }} hidden={index !== step} className="grid gap-6">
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
              <FieldLegend>{reviewTitle}</FieldLegend>
              <FieldDescription>
                {intake.filingStatus ? `Filing status on file: ${filingStatusLabel(intake.filingStatus)}. ` : ""}
                {reviewDetail}
              </FieldDescription>
              <ul className="grid gap-1 text-sm">
                {summary.map((line) => <li key={line}>{line}</li>)}
              </ul>
            </FieldSet>
          ) : null}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        {step > 0 ? <Button type="button" variant="outline" onClick={back}>Back</Button> : null}
        {last ? (
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save data form"}</Button>
        ) : (
          <Button type="button" onClick={next}>Next</Button>
        )}
        {cancelHref ? <Button nativeButton={false} variant="ghost" render={<Link href={cancelHref} />}>Cancel</Button> : null}
      </div>
      {current ? <p className="sr-only">Step {step + 1} of {steps.length}: {dataWizardTitle(current)}</p> : null}
    </form>
  );
}
