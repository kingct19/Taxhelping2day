import { ServiceStatusPicker } from "@/components/portal/service-status-picker";
import { Badge } from "@/components/ui/badge";
import { serviceCardImageSrc, type ServiceCard } from "@/lib/service-cards";
import type { ServiceWorkState } from "@/lib/return-desk";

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
  cards = [],
}: {
  items: ServiceWorkView[];
  taxReturn: boolean;
  action?: (data: FormData) => Promise<void>;
  audience?: "client" | "staff";
  cards?: ServiceCard[];
}) {
  if (items.length === 0) return null;
  const staff = audience === "staff" && Boolean(action);
  const intro = staff
    ? "The client sees the status you choose."
    : taxReturn
      ? "These are on this file with the tax return. The steps above are only the return."
      : "This is the work on this file. The steps above cover the agreement, the records, and payment.";
  const panel = (
    <section className="grid min-w-0 gap-3 rounded-xl border bg-card p-4">
      <div className="grid gap-1">
        <h3 className="text-base font-medium">Services</h3>
        <p className="text-sm text-muted-foreground">{intro}</p>
      </div>
      <ul className="grid gap-2">
        {items.map((item) => {
          const card = cards.find((entry) => entry.id === item.id) ?? null;
          if (staff) return <StaffServiceRow key={item.id} item={item} card={card} />;
          if (!card) {
            return (
              <li key={item.id} className="grid gap-2 rounded-lg border bg-background p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-base font-medium">{item.label}</p>
                  <Badge variant={item.tone}>{item.status}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">{item.detail}</p>
              </li>
            );
          }
          return (
            <li key={item.id} className="grid gap-3 rounded-lg border bg-background p-3 sm:flex sm:items-center sm:gap-4">
              <img src={serviceCardImageSrc(card)} alt="" className="h-36 w-full rounded-lg object-cover sm:h-24 sm:w-36 sm:shrink-0" />
              <div className="grid min-w-0 flex-1 gap-1">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium">{card.title}</p>
                  <Badge variant={item.tone} className="shrink-0">{item.status}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">{card.detail}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
  if (!action) return panel;
  return <form action={action}>{panel}</form>;
}

function StaffServiceRow({ item, card }: { item: ServiceWorkView; card: ServiceCard | null }) {
  return (
    <li className="grid gap-3 rounded-lg border bg-background p-3 sm:flex sm:items-center sm:gap-4">
      {card ? (
        <img src={serviceCardImageSrc(card)} alt="" className="h-36 w-full rounded-lg object-cover sm:h-24 sm:w-36 sm:shrink-0" />
      ) : null}
      <div className="grid min-w-0 flex-1 gap-1">
        <p className="text-sm font-medium">{card?.title ?? item.label}</p>
        <p className="text-sm text-muted-foreground">{card?.detail ?? item.detail}</p>
      </div>
      <ServiceStatusPicker name={item.id} value={item.state} />
    </li>
  );
}
