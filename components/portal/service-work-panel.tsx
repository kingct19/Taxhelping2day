import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { serviceWorkStates, serviceWorkStateLabel, type ServiceWorkState } from "@/lib/return-desk";

export type ServiceWorkView = {
  id: string;
  label: string;
  status: string;
  detail: string;
  tone: "neutral" | "progress" | "success";
  state: ServiceWorkState;
};

export function ServiceWorkPanel({
  items,
  taxReturn,
  action,
  audience = "client",
}: {
  items: ServiceWorkView[];
  taxReturn: boolean;
  action?: (data: FormData) => Promise<void>;
  audience?: "client" | "staff";
}) {
  if (items.length === 0) return null;
  const intro = audience === "staff"
    ? "Set where each service stands. The client sees the same words on their file."
    : taxReturn
      ? "These are on this file with the tax return. The steps above are only the return."
      : "This is the work on this file. The steps above cover the agreement, the records, and payment.";
  const panel = (
    <section className="grid gap-3 rounded-xl border bg-card p-4">
      <div className="grid gap-1">
        <h3 className="text-base font-medium">Services</h3>
        <p className="text-sm text-muted-foreground">{intro}</p>
      </div>
      <ul className="grid gap-3">
        {items.map((item) => (
          <li key={item.id} className="grid gap-2 rounded-lg border bg-background p-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-base font-medium">{item.label}</p>
              <span className="flex flex-wrap items-center gap-2">
                <Badge variant={item.tone}>{item.status}</Badge>
                {action ? (
                  <label className="grid gap-1 text-xs text-muted-foreground">
                    Change status
                    <select name={item.id} defaultValue={item.state} className="h-8 rounded-md border border-input bg-white px-2 text-sm text-foreground">
                      {serviceWorkStates.map((state) => (
                        <option key={state} value={state}>{serviceWorkStateLabel(state)}</option>
                      ))}
                    </select>
                  </label>
                ) : null}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">{item.detail}</p>
          </li>
        ))}
      </ul>
      {action ? <Button type="submit" variant="outline" size="sm" className="w-fit">Save status</Button> : null}
    </section>
  );
  if (!action) return panel;
  return <form action={action}>{panel}</form>;
}
