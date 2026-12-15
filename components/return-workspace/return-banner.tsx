import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Stage } from "@/lib/return-workflow";

function earlyStep(stage: "lead" | "onboarding"): { title: string; detail: string } {
  switch (stage) {
    case "lead":
      return {
        title: "Lead",
        detail: "Move this file to onboarding when the client is ready to start.",
      };
    case "onboarding":
      return {
        title: "Onboarding",
        detail: "Move this file to documents when the client's information is in.",
      };
    default: {
      const exhaustive: never = stage;
      return exhaustive;
    }
  }
}

export function ReturnBanner({
  stage,
  blocker,
  advanceAction,
  advanceLabel,
  advanceNeedsNote,
  openYearAction,
  reopenAction,
}: {
  stage: Stage;
  blocker: string | null;
  advanceAction: ((data: FormData) => Promise<void>) | null;
  advanceLabel: string | null;
  advanceNeedsNote: boolean;
  openYearAction: (() => Promise<void>) | null;
  reopenAction: () => Promise<void>;
}) {
  if (stage === "canceled") {
    return (
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-3">
        <div className="grid gap-1">
          <p className="text-sm font-medium">Canceled</p>
          <p className="text-sm text-muted-foreground">This file is closed. It stays off the active stages until someone reopens it.</p>
        </div>
        <form action={reopenAction}>
          <Button type="submit" size="sm" variant="outline">Reopen</Button>
        </form>
      </section>
    );
  }
  if (stage === "lead" || stage === "onboarding") {
    const step = earlyStep(stage);
    return (
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">{step.title}</p>
          <p className="text-sm text-muted-foreground">{step.detail}</p>
        </div>
        {advanceAction && advanceLabel ? (
          <form action={advanceAction} className="flex flex-wrap items-center gap-2">
            <Input
              name="note"
              required={advanceNeedsNote}
              maxLength={500}
              placeholder={advanceNeedsNote ? "What should the team know?" : "Note for the team, optional"}
              aria-label="Note for the team"
              className="h-8 w-56"
            />
            <Button type="submit" size="sm">{advanceLabel}</Button>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">{blocker ?? "This file cannot move forward yet."}</p>
        )}
      </section>
    );
  }
  if (stage === "renewal") {
    return (
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-3">
        <p className="text-sm">Delivery is complete. This file is in year-round services.</p>
        {openYearAction ? (
          <form action={openYearAction}>
            <Button type="submit" size="sm">Open next tax year</Button>
          </form>
        ) : null}
      </section>
    );
  }
  return null;
}
