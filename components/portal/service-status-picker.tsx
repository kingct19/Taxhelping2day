"use client";

import { serviceWorkStates, serviceWorkStateLabel, type ServiceWorkState } from "@/lib/return-desk";

export function ServiceStatusPicker({ name, value }: { name: string; value: ServiceWorkState }) {
  return (
    <div key={value} role="radiogroup" aria-label="Status" className="inline-flex rounded-lg bg-muted p-0.5">
      {serviceWorkStates.map((state) => (
        <label key={state} className="cursor-pointer">
          <input
            type="radio"
            name={name}
            value={state}
            defaultChecked={state === value}
            className="peer sr-only"
            onChange={(event) => event.currentTarget.form?.requestSubmit()}
          />
          <span className="block rounded-md px-2.5 py-1 text-sm text-muted-foreground peer-checked:bg-background peer-checked:font-medium peer-checked:text-foreground peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
            {serviceWorkStateLabel(state)}
          </span>
        </label>
      ))}
    </div>
  );
}
