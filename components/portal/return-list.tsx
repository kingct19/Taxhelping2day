"use client";

import { useState } from "react";
import { PortalAvatar } from "@/components/portal/portal-avatar";
import { Badge } from "@/components/ui/badge";
import { type ReturnWorker } from "@/components/portal/return-worker";
import { RememberLink } from "@/components/remember-view";
import { viewCookie } from "@/lib/view-cookie";
import { cn } from "@/lib/utils";

export type PortalReturnItem = {
  id: string;
  title: string;
  form: string;
  canceled?: boolean;
  need: number;
  review: number;
  complete: number;
  paymentDue?: boolean;
  intake?: boolean;
  work?: { label: string; status: string; tone: "neutral" | "progress" | "success" }[];
  worker: ReturnWorker;
};

function statusLine(item: PortalReturnItem): string {
  if (item.canceled) return "Canceled";
  if (item.intake) return "Intake forms";
  const parts: string[] = [];
  if (item.need > 0) parts.push(`${item.need} need files`);
  if (item.review > 0) parts.push(`${item.review} under review`);
  if (item.complete > 0) parts.push(`${item.complete} complete`);
  return parts.length > 0 ? parts.join(" · ") : "No files yet";
}

export function ReturnList({ items, selectedId }: { items: PortalReturnItem[]; selectedId: string }) {
  const [pressed, setPressed] = useState<string | null>(null);
  const activeId = pressed && pressed !== selectedId ? pressed : selectedId;

  return (
    <aside className="grid h-fit gap-2 rounded-xl border bg-card p-2 lg:sticky lg:top-4">
      <p className="px-2 pt-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Files</p>
      <div className="grid gap-1">
        {items.map((item) => {
          const active = item.id === activeId;
          return (
            <RememberLink
              key={item.id}
              view={viewCookie.portalReturn}
              value={item.id}
              href={`/portal/documents?return=${item.id}`}
              scroll={false}
              onClick={() => setPressed(item.id)}
              className={cn(
                "rounded-lg px-3 py-2 text-left transition-colors duration-300 ease-out",
                active ? "bg-secondary" : "hover:bg-muted",
              )}
            >
              <span className="flex items-start gap-2">
                <PortalAvatar id={item.worker.id} name={item.worker.name} email={item.worker.email} avatarPath={item.worker.avatarPath} imageUrl={item.worker.imageUrl} className="mt-0.5 size-8 text-[10px]" />
                <span className="min-w-0">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-sm font-medium">{item.title}</span>
                    {item.paymentDue ? <Badge variant="warning">Payment due</Badge> : null}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">{item.worker.name}</span>
                  {item.form ? <span className="block text-xs text-muted-foreground">Form {item.form}</span> : null}
                  {item.work && item.work.length > 0 ? (
                    <span className="mt-1 flex flex-wrap gap-1">
                      {item.work.map((row) => (
                        <Badge key={row.label} variant={row.tone}>{row.label} · {row.status}</Badge>
                      ))}
                    </span>
                  ) : null}
                  <span className="block text-xs text-muted-foreground">{statusLine(item)}</span>
                </span>
              </span>
            </RememberLink>
          );
        })}
      </div>
    </aside>
  );
}
