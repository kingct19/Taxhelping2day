"use client";

import { useRef, useState, useTransition } from "react";
import { clearServiceCardImage, saveFilingCatalog, saveServiceCardImage } from "@/lib/actions";
import type { FeeSchedule } from "@/lib/fee-schedule";
import type { FilingCatalog } from "@/lib/filing-catalog";
import { Pencil } from "@/lib/icons";
import { serviceCardImageSrc, type ServiceCard, type ServiceCardId } from "@/lib/service-cards";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type RateRow = { key: keyof FeeSchedule; label: string; hint?: string };
type RateGroup = { title?: string; note?: string; rows: RateRow[] };

const sections: { id: ServiceCardId | "other"; groups: RateGroup[] }[] = [
  {
    id: "tax_return",
    groups: [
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
        ],
      },
    ],
  },
  {
    id: "bookkeeping",
    groups: [{
      note: "Full service is quoted for each client.",
      rows: [
        { key: "bookkeepingBasic", label: "Basic", hint: "Each month" },
        { key: "bookkeepingMid", label: "Mid", hint: "Each month" },
      ],
    }],
  },
  {
    id: "payroll",
    groups: [{
      rows: [
        { key: "wageFilingSmall", label: "W-2 and 1099 filing", hint: "1 to 10 forms" },
        { key: "wageFilingMedium", label: "W-2 and 1099 filing", hint: "11 to 24 forms" },
        { key: "wageFilingLarge", label: "W-2 and 1099 filing", hint: "25 to 50 forms" },
      ],
    }],
  },
  {
    id: "estimates",
    groups: [{ rows: [{ key: "quarterlyEstimates", label: "Quarterly estimates" }] }],
  },
  {
    id: "planning",
    groups: [{ rows: [{ key: "planning", label: "Tax planning" }] }],
  },
  {
    id: "audit",
    groups: [{ note: "Included with returns the firm prepares.", rows: [{ key: "auditHourly", label: "Each hour", hint: "Court appearances and travel only" }] }],
  },
  {
    id: "other",
    groups: [{
      title: "Engagement fee",
      note: "Charged when a client signs up and credited to their first service invoice.",
      rows: [
        { key: "engagementFee", label: "Engagement fee" },
        { key: "cancellationCharge", label: "Kept on cancellation", hint: "The rest is refunded if the client cancels before the first invoice" },
      ],
    }, {
      title: "Other charges",
      rows: [
        { key: "lateFee", label: "Late fee", hint: "After 30 days" },
        { key: "returnedCheck", label: "Returned check" },
        { key: "storageMonthly", label: "File storage", hint: "Each month" },
      ],
    }],
  },
];

const rateRows = sections.flatMap((section) => section.groups.flatMap((group) => group.rows));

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

function ServiceCardRow({
  card,
  busy,
  onTitle,
  onDetail,
  onReplace,
  onStock,
}: {
  card: ServiceCard;
  busy: boolean;
  onTitle: (title: string) => void;
  onDetail: (detail: string) => void;
  onReplace: (id: ServiceCard["id"], data: FormData, form: HTMLFormElement) => void;
  onStock: (id: ServiceCard["id"]) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const stock = card.image.startsWith("/photos/");

  return (
    <div className="flex items-center gap-4 p-3">
      <div className="relative h-24 w-36 shrink-0">
        <img src={serviceCardImageSrc(card)} alt="" className="h-full w-full rounded-lg object-cover" />
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onReplace(card.id, new FormData(event.currentTarget), event.currentTarget);
          }}
        >
          <input
            ref={fileRef}
            type="file"
            name="image"
            accept="image/jpeg,image/png,image/webp"
            required
            className="sr-only"
            tabIndex={-1}
            onChange={(event) => {
              if (!event.currentTarget.files?.length) return;
              event.currentTarget.form?.requestSubmit();
            }}
          />
        </form>
        <button
          type="button"
          aria-label={`Replace the ${card.title} image`}
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className={`absolute inset-0 flex items-center justify-center rounded-lg bg-black/45 text-white transition-opacity focus-visible:opacity-100 disabled:cursor-progress ${busy ? "opacity-100" : "opacity-0 hover:opacity-100"}`}
        >
          <Pencil size={18} />
        </button>
      </div>
      <div className="grid min-w-0 flex-1 gap-2">
        <Input aria-label={`${card.title} title`} value={card.title} maxLength={80} onChange={(event) => onTitle(event.target.value)} />
        <textarea
          aria-label={`${card.title} description`}
          value={card.detail}
          maxLength={240}
          rows={2}
          className="rounded-lg border border-input bg-white px-3 py-2 text-sm dark:bg-background"
          onChange={(event) => onDetail(event.target.value)}
        />
        {stock ? null : (
          <Button type="button" variant="ghost" size="sm" className="w-fit" disabled={busy} onClick={() => onStock(card.id)}>
            Use the stock photo
          </Button>
        )}
      </div>
    </div>
  );
}

export function PriceListEditor({ catalog }: { catalog: FilingCatalog }) {
  const [text, setText] = useState<Record<string, string>>(() => Object.fromEntries(rateRows.map((row) => [row.key, dollars(catalog.rates[row.key])])));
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
  for (const row of rateRows) {
    const cents = toCents(text[row.key] ?? "");
    if (cents !== null) rates[row.key] = cents;
  }
  const example = rates.joint1040 + rates.schedule + rates.state;

  function save() {
    if (rateRows.some((row) => toCents(text[row.key] ?? "") === null)) {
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
      {imageNotice ? <p role="alert" className="text-sm text-destructive">{imageNotice}</p> : null}
      {sections.map((section) => {
        const card = section.id === "other" ? null : cards.find((item) => item.id === section.id) ?? null;
        return (
          <section key={section.id} className="overflow-hidden rounded-xl border bg-card">
            {card ? (
              <div className="border-b">
                <ServiceCardRow
                  card={card}
                  busy={imagePending === card.id}
                  onTitle={(title) => {
                    setSaved(false);
                    setCards((current) => current.map((item) => (item.id === card.id ? { ...item, title } : item)));
                  }}
                  onDetail={(detail) => {
                    setSaved(false);
                    setCards((current) => current.map((item) => (item.id === card.id ? { ...item, detail } : item)));
                  }}
                  onReplace={replaceImage}
                  onStock={useStockPhoto}
                />
              </div>
            ) : null}
            {section.groups.map((group) => (
              <div key={group.title ?? group.rows[0]?.key} className="border-b last:border-b-0">
                {group.title ? (
                  <div className="px-4 pt-3">
                    <h2 className="text-sm font-medium">{group.title}</h2>
                    {group.note ? <p className="text-sm text-muted-foreground">{group.note}</p> : null}
                  </div>
                ) : null}
                <div className="divide-y px-4">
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
                          aria-label={card ? `${card.title}, ${row.label}` : row.label}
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
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
