import Link from "next/link";
import { letterActivity } from "@/components/letter-trail";
import { SmartdocThumb } from "@/components/smartdocs/smartdoc-thumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { IntakeFormRow } from "@/lib/intake-portal";
import { shortDateTime } from "@/lib/return-progress";

function FormStatus({ row }: { row: IntakeFormRow }) {
  if (row.phase === "needed" || row.id === "data") {
    const done = row.id === "data" && row.phase === "signed";
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Badge variant={done ? "success" : row.href ? "warning" : "neutral"}>{done ? "Done" : row.href ? "Needs you" : "Not started"}</Badge>
        <span className="text-sm text-muted-foreground">{row.detail}</span>
      </div>
    );
  }
  const activity = letterActivity({ phase: row.phase, sentAt: row.sentAt, openedAt: row.openedAt, signedAt: row.signedAt });
  const beside = [row.detail, activity.at ? shortDateTime(activity.at) : null].filter(Boolean).join(" · ");
  return (
    <div className="grid gap-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Badge variant={activity.tone}>{activity.label}</Badge>
        {beside ? <span className="text-sm text-muted-foreground">{beside}</span> : null}
      </div>
      {activity.lines.length > 0 ? (
        <ul className="grid gap-0.5 text-xs text-muted-foreground">
          {activity.lines.map((line) => (
            <li key={line.label}>{line.label} · {shortDateTime(line.at)}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function IntakeForms({ rows }: { rows: IntakeFormRow[] }) {
  return (
    <section className="grid gap-3">
      <h2 className="font-serif text-2xl">Intake forms</h2>
      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <SmartdocThumb src={row.preview} name={row.title} />
              <div className="grid min-w-0 gap-1">
                <p className="text-sm font-medium">{row.title}</p>
                <FormStatus row={row} />
              </div>
            </div>
            {row.href ? (
              <Button
                nativeButton={false}
                size="sm"
                className="w-fit"
                render={row.external ? <a href={row.href} target="_blank" rel="noreferrer" /> : <Link href={row.href} />}
              >
                {row.external ? "Review and sign" : row.phase === "declined" ? "Message the firm" : "Open"}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
