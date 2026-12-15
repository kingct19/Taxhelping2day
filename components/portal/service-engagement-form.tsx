"use client";

import { useActionState, useRef, useState } from "react";
import { saveServiceEngagementForm } from "@/lib/actions";
import { ServiceOfferCard } from "@/components/portal/service-offer-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { bookkeepingTierLabel, bookkeepingTiers, type BookkeepingTier } from "@/lib/fee-schedule";
import { estimatesRecommended } from "@/lib/letter-services";
import type { PresentedServiceCard, ServiceCardId } from "@/lib/service-cards";
import { serviceLines, type FormResult, type ServiceLine } from "@/lib/types";

type Audience = "person" | "business" | "organization";

type FilingType = { id: string; label: string; form: string };

function isServiceLine(id: ServiceCardId): id is ServiceLine {
  return serviceLines.some((line) => line === id);
}

function returnAudience(type: FilingType): Audience {
  const digits = type.form.replace(/\D/g, "");
  if (type.id === "individual" || digits.startsWith("1040")) return "person";
  if (type.id === "nonprofit" || type.form.includes("990")) return "organization";
  return "business";
}

function typesFor(audience: Audience, types: FilingType[]): FilingType[] {
  const matched = types.filter((type) => returnAudience(type) === audience);
  return matched.length > 0 ? matched : types;
}

export function ServiceEngagementForm({
  profileId,
  returnId,
  year,
  years,
  entity,
  who,
  services,
  choices,
  cards,
  filingTypes,
  lockIdentity = false,
  identity,
}: {
  profileId?: string;
  returnId?: string;
  year: number;
  years: number[];
  entity: string;
  who: Audience;
  services: ServiceLine[];
  choices: { bookkeepingMonths: number; bookkeepingTier: BookkeepingTier; payrollForms: number; auditRequested: boolean };
  cards: PresentedServiceCard[];
  filingTypes: FilingType[];
  lockIdentity?: boolean;
  identity?: { name: string; phone: string; address: string; city: string; state: string; zip: string; taxIdOnFile: boolean };
}) {
  const [picked, setPicked] = useState<ServiceLine[]>(services);
  const [audit, setAudit] = useState(choices.auditRequested);
  const [audience, setAudience] = useState<Audience>(who);
  const [filingType, setFilingType] = useState(filingTypes[0]?.id ?? "");
  const [chosenYear, setChosenYear] = useState(year);
  const [step, setStep] = useState(0);
  const [notice, setNotice] = useState("");
  const [saved, saveAction, saving] = useActionState(async (_state: FormResult, data: FormData) => saveServiceEngagementForm(data), { error: null });
  const formRef = useRef<HTMLFormElement>(null);
  const visibleTypes = typesFor(audience, filingTypes);
  const filingValue = visibleTypes.some((type) => type.id === filingType) ? filingType : visibleTypes[0]?.id ?? "";
  const taxReturn = picked.includes("tax_return");
  const selectedType = visibleTypes.find((type) => type.id === filingValue);
  const recommendEstimates = estimatesRecommended(picked, selectedType && returnAudience(selectedType) === "business" ? "business" : filingValue);
  const estimatesTitle = cards.find((card) => card.id === "estimates")?.title ?? "Quarterly estimated tax payments";
  const bookkeeping = picked.includes("bookkeeping");
  const payroll = picked.includes("payroll");
  const confirmsInfo = !lockIdentity;
  const onServices = !confirmsInfo || step === 0;

  function toggle(line: ServiceLine, on: boolean) {
    setNotice("");
    setPicked((current) => {
      const next = on ? [...current, line] : current.filter((item) => item !== line);
      return serviceLines.filter((item) => next.includes(item));
    });
  }

  function toggleCard(id: ServiceCardId) {
    if (id === "audit") {
      setNotice("");
      setAudit((current) => !current);
      return;
    }
    if (isServiceLine(id)) toggle(id, !picked.includes(id));
  }

  function cardAdded(id: ServiceCardId): boolean {
    if (id === "audit") return audit;
    return isServiceLine(id) && picked.includes(id);
  }

  const chosenLabels = [
    ...picked.map((line) => cards.find((card) => card.id === line)?.title ?? line),
    ...(audit ? [cards.find((card) => card.id === "audit")?.title ?? "Audit representation"] : []),
  ];

  function continueToInfo(form: HTMLFormElement) {
    if (picked.length === 0) {
      setNotice("Choose at least one service.");
      return;
    }
    const pane = form.querySelector("[data-step='services']");
    const fields = pane?.querySelectorAll("input, select, textarea") ?? [];
    for (const field of fields) {
      if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)) continue;
      if (!field.checkValidity()) {
        field.reportValidity();
        return;
      }
    }
    setNotice("");
    setStep(1);
  }

  return (
    <form ref={formRef} action={saveAction} className="grid gap-4 text-sm">
      {profileId ? <input type="hidden" name="profileId" value={profileId} /> : null}
      {returnId ? <input type="hidden" name="returnId" value={returnId} /> : null}
      {picked.map((line) => <input key={line} type="hidden" name="services" value={line} />)}
      {audit ? <input type="hidden" name="audit" value="yes" /> : null}
      {confirmsInfo ? (
        <ol className="flex gap-4 text-sm">
          <li className={onServices ? "font-medium" : "text-muted-foreground"}>1. Services</li>
          <li className={onServices ? "text-muted-foreground" : "font-medium"}>2. Confirm your information</li>
        </ol>
      ) : null}
      {notice || saved.error ? <p role="alert" className="text-sm text-destructive">{notice || saved.error}</p> : null}
      <div data-step="services" hidden={!onServices} className={onServices ? "grid gap-4" : undefined}>
        <div className="grid gap-4 sm:grid-cols-2">
          {cards.map((card) => (
            <ServiceOfferCard
              key={card.id}
              title={card.title}
              detail={card.detail}
              imageSrc={card.imageSrc}
              imageAlt={card.imageAlt}
              price={card.price}
              added={cardAdded(card.id)}
              onAdd={() => toggleCard(card.id)}
            />
          ))}
        </div>
        {lockIdentity ? (
          <>
            <input type="hidden" name="year" value={year} />
            <input type="hidden" name="entity" value={entity} />
            <input type="hidden" name="who" value={who} />
          </>
        ) : (
          <>
            <label className="grid gap-1">
              Year
              <select name="year" value={chosenYear} onChange={(event) => setChosenYear(Number(event.target.value))} className="h-9 rounded-lg border border-input bg-white px-2">
                {years.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <fieldset className="grid gap-2">
              <legend>Who the work is for</legend>
              <label className="flex items-center gap-2"><input type="radio" name="who" value="person" checked={audience === "person"} onChange={() => setAudience("person")} required /> A person</label>
              <label className="flex items-center gap-2"><input type="radio" name="who" value="business" checked={audience === "business"} onChange={() => setAudience("business")} /> A business</label>
              <label className="flex items-center gap-2"><input type="radio" name="who" value="organization" checked={audience === "organization"} onChange={() => setAudience("organization")} /> An organization</label>
            </fieldset>
          </>
        )}
        {taxReturn ? (
          <label className="grid gap-1">
            Return type
            <select name="filingType" value={filingValue} onChange={(event) => setFilingType(event.target.value)} required className="h-9 rounded-lg border border-input bg-white px-2">
              {visibleTypes.map((type) => <option key={type.id} value={type.id}>{type.label} · Form {type.form}</option>)}
            </select>
          </label>
        ) : null}
        {recommendEstimates ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 p-3">
            <p>Business returns usually need {estimatesTitle.toLowerCase()} so the next tax bill does not arrive all at once. We recommend adding it.</p>
            <Button type="button" variant="outline" size="sm" onClick={() => toggle("estimates", true)}>Add {estimatesTitle.toLowerCase()}</Button>
          </div>
        ) : null}
        {bookkeeping ? (
          <label className="grid gap-1">
            Bookkeeping level
            <select name="bookkeepingTier" defaultValue={choices.bookkeepingTier} className="h-9 rounded-lg border border-input bg-white px-2">
              {bookkeepingTiers.map((tier) => <option key={tier} value={tier}>{bookkeepingTierLabel(tier)}</option>)}
            </select>
          </label>
        ) : null}
        {bookkeeping ? (
          <label className="grid gap-1">
            Bookkeeping months
            <Input name="bookkeepingMonths" type="number" min={1} max={12} required defaultValue={choices.bookkeepingMonths} />
          </label>
        ) : null}
        {payroll ? (
          <label className="grid gap-1">
            W-2 and 1099 forms for payroll
            <Input name="payrollForms" type="number" min={1} max={500} required defaultValue={choices.payrollForms > 0 ? choices.payrollForms : ""} />
          </label>
        ) : null}
      </div>
      {confirmsInfo ? (
        <div hidden={onServices} className={onServices ? undefined : "grid gap-4"}>
          <p className="text-sm text-muted-foreground">
            {chosenYear} · {chosenLabels.join(", ")}
          </p>
          <label className="grid gap-1">
            Legal name
            <Input name="contactName" defaultValue={identity?.name || entity} maxLength={150} required />
          </label>
          <label className="grid gap-1">
            Phone
            <Input name="phone" defaultValue={identity?.phone ?? ""} inputMode="tel" required />
          </label>
          <label className="grid gap-1">
            Street address
            <Input name="address" defaultValue={identity?.address ?? ""} maxLength={200} required />
          </label>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1">City<Input name="city" defaultValue={identity?.city ?? ""} /></label>
            <label className="grid gap-1">State<Input name="state" defaultValue={identity?.state ?? ""} maxLength={2} /></label>
            <label className="grid gap-1">ZIP<Input name="zip" defaultValue={identity?.zip ?? ""} /></label>
          </div>
          <label className="grid gap-1">
            Taxpayer ID
            <Input name="taxId" inputMode="numeric" placeholder={identity?.taxIdOnFile ? "On file. Enter it only to replace it." : "9 digits"} />
          </label>
          <label className="grid gap-1">
            Name on this engagement
            <Input name="entity" defaultValue={entity} maxLength={150} required />
          </label>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {confirmsInfo && !onServices ? (
          <Button type="button" variant="outline" onClick={() => setStep(0)}>Back</Button>
        ) : null}
        {onServices && confirmsInfo ? (
          <Button type="button" onClick={() => { if (formRef.current) continueToInfo(formRef.current); }}>Continue</Button>
        ) : (
          <Button type="submit" disabled={saving}>{saving ? "Saving…" : returnId ? "Save services" : "Open this service"}</Button>
        )}
      </div>
    </form>
  );
}
