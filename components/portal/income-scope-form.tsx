"use client";

import { Button } from "@/components/ui/button";
import { saveIncomeScope } from "@/lib/actions";
import type { FilingNeed } from "@/lib/filing-needs";

const options = [
  { id: "farm", label: "Farm income and expenses" },
  { id: "k1", label: "Schedule K-1s" },
] as const satisfies { id: FilingNeed; label: string }[];

export function IncomeScopeForm({ returnId, needs }: { returnId: string; needs: readonly FilingNeed[] }) {
  return (
    <form action={saveIncomeScope} className="grid gap-2 rounded-xl border bg-card px-3 py-3">
      <input type="hidden" name="returnId" value={returnId} />
      <div>
        <h2 className="text-sm font-medium">Also include</h2>
        <p className="mt-1 text-sm text-muted-foreground">Check these only when this return has farm activity or a Schedule K-1.</p>
      </div>
      {options.map((option) => (
        <label key={option.id} className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" name="need" value={option.id} defaultChecked={needs.includes(option.id)} />
          {option.label}
        </label>
      ))}
      <Button type="submit" className="h-11 w-fit">Save</Button>
    </form>
  );
}