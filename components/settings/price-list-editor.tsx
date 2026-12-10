"use client";

import { useState, useTransition } from "react";
import { clearServiceCardImage, saveFilingCatalog, saveServiceCardImage } from "@/lib/actions";
import { ServiceOfferCard } from "@/components/portal/service-offer-card";
import type { FeeSchedule } from "@/lib/fee-schedule";
import type { FilingCatalog } from "@/lib/filing-catalog";
import { serviceCardImageSrc, serviceCardPrice, type ServiceCard } from "@/lib/service-cards";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const groups: { title: string; note?: string; rows: { key: keyof FeeSchedule; label: string; hint?: string }[] }[] = [
  {
    title: "Personal returns",
    note: "A single return includes two W-2s. A joint return includes three.",
    rows: [
      { key: "single1040", label: "1040, single", hint: "Includes two W-2s" },
      { key: "joint1040", label: "1040, joint", hint: "Includes three W-2s" },
      { key: "extraW2", label: "Each extra W-2" },
      { key: "schedule", label: "First schedule", hint: "B, C, D, E, or F" },
      { key: "extraSchedule", label: "Each extra schedule" },
    ],
  },
  {
    title: "Business returns",
    rows: [
      { key: "form1065", label: "Partnership, Form 1065" },
      { key: "form1041", label: "Trust or estate, Form 1041" },
      { key: "form1120s", label: "S corporation, Form 1120-S" },
      { key: "form1120", label: "C corporation, Form 1120" },
    ],
  },
  {
    title: "Added to a return",
    rows: [
      { key: "state", label: "Each state return" },
      { key: "extension", label: "Extension" },
      { key: "complexity", label: "Complexity", hint: "Starting amount" },
      { key: "itinRenewal", label: "ITIN renewal" },
      { key: "itinApplication", label: "ITIN application" },
      { key: "entityFormation", label: "Entity formation", hint: "Starting amount" },
      { key: "wageFilingSmall", label: "W-2 and 1099 filing", hint: "1 to 10 forms" },
      { key: "wageFilingMedium", label: "W-2 and 1099 filing", hint: "11 to 24 forms" },
      { key: "wageFilingLarge", label: "W-2 and 1099 filing", hint: "25 to 50 forms" },
    ],
  },
  {
    title: "Year-round services",
    note: "A bookkeeping quote starts at the low monthly rate. Tax planning and quarterly estimates are flat fees.",
    rows: [
      { key: "planning", label: "Tax planning" },
      { key: "quarterlyEstimates", label: "Quarterly estimates" },
    ],
  },
  {
    title: "Other charges",
    rows: [
      { key: "lateFee", label: "Late fee", hint: "After 30 days" },
      { key: "returnedCheck", label: "Returned check" },
      { key: "storageMonthly", label: "File storage", hint: "Each month" },
      { key: "bookkeepingLow", label: "Bookkeeping", hint: "Each month, low" },
      { key: "bookkeepingHigh", label: "Bookkeeping", hint: "Each month, high" },
      { key: "auditHourly", label: "Audit representation", hint: "Each hour" },
    ],
  },
];

function dollars(cents: number) {
  return (cents / 100).toFixed(2);
}

function money(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

function toCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/[$,]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, fraction = ""] = cleaned.split(".");
  return Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
}

export function PriceListEditor({ catalog }: { catalog: FilingCatalog }) {
  const [text, setText] = useState<Record<string, string>>(() => Object.fromEntries(groups.flatMap((group) => group.rows.map((row) => [row.key, dollars(catalog.rates[row.key])]))));
  const [baseline, setBaseline] = useState(text);
  const [cards, setCards] = useState<ServiceCard[]>(catalog.serviceCards);
  const [cardBaseline, setCardBaseline] = useState(catalog.serviceCards);
  const [error, setError] = useState<string | null>(null);
  const [imageNotice, setImageNotice] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const [imagePending, setImagePending] = useState<string | null>(null);
  const dirty = JSON.stringify(text) !== JSON.stringify(baseline) || JSON.stringify(cards) !== JSON.stringify(cardBaseline);
  const rates = { ...catalog.rates };
  for (const group of groups) {
    for (const row of group.rows) {
      const cents = toCents(text[row.key] ?? "");
      if (cents !== null) rates[row.key] = cents;
    }
  }
  const example = rates.joint1040 + rates.schedule + rates.state;

  function save() {
    if (groups.some((group) => group.rows.some((row) => toCents(text[row.key] ?? "") === null))) {
      setError("Enter each price in dollars, like 150 or 150.00.");
      setSaved(false);
      return;
    }
    const data = new FormData();
    data.set("catalog", JSON.stringify({ types: catalog.types, rates, serviceCards: cards }));
    startTransition(async () => {
      const result = await saveFilingCatalog({ error: null }, data);
      setError(result.error);
      setSaved(result.error === null);
      if (result.error === null) {
        setBaseline(text);
        setCardBaseline(cards);
      }
    });
  }

  function rememberImage(id: ServiceCard["id"], image: string, imageAlt?: string) {
    const apply = (current: ServiceCard[]) => current.map((card) => (card.id === id ? { ...card, image, imageAlt: imageAlt ?? card.imageAlt } : card));
    setCards(apply);
    setCardBaseline(apply);
  }

  function replaceImage(id: ServiceCard["id"], data: FormData, form: HTMLFormElement) {
    setImageNotice(null);
    setImagePending(id);
    startTransition(async () => {
      const result = await saveServiceCardImage(id, data);
      setImagePending(null);
      if (result.error || !result.image) {
        setImageNotice(result.error ?? "Could not save that image.");
        return;
      }
      rememberImage(id, result.image);
      form.reset();
    });
  }

  function useStockPhoto(id: ServiceCard["id"]) {
    setImageNotice(null);
    setImagePending(id);
    startTransition(async () => {
      const result = await clearServiceCardImage(id);
      setImagePending(null);
      if (result.error || !result.image || !result.imageAlt) {
        setImageNotice(result.error ?? "Could not restore that photo.");
        return;
      }
      rememberImage(id, result.image, result.imageAlt);
    });
  }

  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {error ? <span role="alert" className="text-destructive">{error}</span> : null}
          {!error && dirty ? "A joint return with one schedule and one state return would be " : null}
          {!error && dirty ? <span className="font-medium text-foreground">{money(example)}</span> : null}
          {!error && dirty ? "." : null}
          {!error && !dirty && saved ? "Saved. The next estimate uses these prices." : null}
          {!error && !dirty && !saved ? <>A joint return with one schedule and one state return is <span className="font-medium text-foreground">{money(example)}</span>.</> : null}
        </p>
        <Button type="button" onClick={save} disabled={pending || !dirty}>{pending && !imagePending ? "Saving" : "Save"}</Button>
      </div>
      <section className="grid gap-3">
        <div>
          <h2 className="text-sm font-medium">Services</h2>
          <p className="text-sm text-muted-foreground">These cards are what a client sees when they add a service. The price comes from the rates below.</p>
          {imageNotice ? <p role="alert" className="text-sm text-destructive">{imageNotice}</p> : null}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {cards.map((card) => (
            <div key={card.id} className="grid gap-3">
              <ServiceOfferCard
                title={card.title}
                detail={card.detail}
                imageSrc={serviceCardImageSrc(card)}
                imageAlt={card.imageAlt}
                price={serviceCardPrice(card.id, rates)}
              />
              <label className="grid gap-1 text-sm">
                Title
                <Input
                  value={card.title}
                  maxLength={80}
                  onChange={(event) => {
                    setSaved(false);
                    setCards((current) => current.map((item) => (item.id === card.id ? { ...item, title: event.target.value } : item)));
                  }}
                />
              </label>
              <label className="grid gap-1 text-sm">
                Detail
                <textarea
                  value={card.detail}
                  maxLength={240}
                  rows={3}
                  className="rounded-lg border border-input bg-white px-3 py-2 text-sm"
                  onChange={(event) => {
                    setSaved(false);
                    setCards((current) => current.map((item) => (item.id === card.id ? { ...item, detail: event.target.value } : item)));
                  }}
                />
              </label>
              <form
                className="flex flex-wrap items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  replaceImage(card.id, new FormData(event.currentTarget), event.currentTarget);
                }}
              >
                <input type="file" name="image" accept="image/jpeg,image/png,image/webp" required className="text-sm" />
                <Button type="submit" variant="outline" disabled={imagePending === card.id}>{imagePending === card.id ? "Saving" : "Replace image"}</Button>
              </form>
              {card.image.startsWith("/photos/") ? null : (
                <Button type="button" variant="ghost" disabled={imagePending === card.id} onClick={() => useStockPhoto(card.id)}>Use the stock photo</Button>
              )}
            </div>
          ))}
        </div>
      </section>
      {groups.map((group) => (
        <section key={group.title} className="grid gap-2">
          <div>
            <h2 className="text-sm font-medium">{group.title}</h2>
            {group.note ? <p className="text-sm text-muted-foreground">{group.note}</p> : null}
          </div>
          <div className="divide-y rounded-xl border bg-card px-4">
            {group.rows.map((row) => (
              <label key={row.key} className="flex items-center justify-between gap-4 py-3">
                <span>
                  <span className="block text-sm">{row.label}</span>
                  {row.hint ? <span className="block text-xs text-muted-foreground">{row.hint}</span> : null}
                </span>
                <span className="relative w-28 shrink-0">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">$</span>
                  <Input
                    className="pl-6 text-right tabular-nums"
                    inputMode="decimal"
                    aria-label={row.label}
                    value={text[row.key] ?? ""}
                    onChange={(event) => {
                      setSaved(false);
                      setError(null);
                      setText((current) => ({ ...current, [row.key]: event.target.value }));
                    }}
                  />
                </span>
              </label>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
