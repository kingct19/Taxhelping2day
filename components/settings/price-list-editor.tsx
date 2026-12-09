"use client";

import { useState, useTransition } from "react";
import { saveFilingCatalog } from "@/lib/actions";
import type { FeeSchedule } from "@/lib/fee-schedule";
import type { FilingCatalog } from "@/lib/filing-catalog";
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
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const dirty = JSON.stringify(text) !== JSON.stringify(baseline);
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
    data.set("catalog", JSON.stringify({ types: catalog.types, rates }));
    startTransition(async () => {
      const result = await saveFilingCatalog({ error: null }, data);
      setError(result.error);
      setSaved(result.error === null);
      if (result.error === null) setBaseline(text);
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
        <Button type="button" onClick={save} disabled={pending || !dirty}>{pending ? "Saving" : "Save prices"}</Button>
      </div>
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
