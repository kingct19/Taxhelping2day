import type { ReactNode } from "react";
import Link from "next/link";
import { BillingLogo } from "@/components/logos/billing-logo";
import { InvoiceDialog } from "@/components/return-workspace/invoice-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { activityBadgeVariant, describeActivity, returnTabHref, shortDate, shortDateTime } from "@/lib/return-progress";
import { readinessLabel, type WorkAction, type WorkflowState } from "@/lib/return-readiness";
import { readinessTone, type StatusTone } from "@/lib/status-tone";
import { cn } from "@/lib/utils";
import type { InvoiceStatus, Message } from "@/lib/types";
import type { BillingDesk } from "@/lib/integrations/invoicing-provider";

function actionVerb(action: WorkAction): string {
  if (action.id.startsWith("doc:")) return "Review";
  if (action.id === "documents") return "Open documents";
  if (action.id === "payment") {
    if (action.title.startsWith("Waiting")) return "View";
    if (action.title.startsWith("Send")) return "Send invoice";
    return "Create invoice";
  }
  if (action.id === "letter") return action.title.startsWith("Send") ? "Send forms" : "View forms";
  if (action.id === "reviewer") return "Assign";
  if (action.id === "authorization") return "Request signature";
  if (action.id.startsWith("filing:")) return action.title.startsWith("Correct") ? "Correct" : "Record";
  if (action.id.startsWith("issue:")) return "Open";
  return "Open";
}

function actionContext(action: WorkAction): string {
  const who = action.who === "Client"
    ? "Waiting on the client"
    : action.who === "Preparer"
      ? "For the preparer"
      : action.who === "Reviewer"
        ? "For the reviewer"
        : action.who === "Owner"
          ? "For the owner"
          : action.who === "Firm"
            ? "For the firm"
            : action.who === "Unassigned"
              ? "No preparer assigned"
              : action.who === "Assigned"
                ? "Assigned"
                : action.who;
  const parts = [who];
  if (action.due) parts.push(`due ${shortDate(action.due)}`);
  if (!action.blocking && action.priority === "low") parts.push("when there is time");
  return parts.join(" · ");
}

type Step = WorkflowState["stages"][number];

function stepName(id: Step["id"]): string {
  switch (id) {
    case "letter":
      return "Intake forms";
    case "documents":
      return "Documents";
    case "payment":
      return "Payment";
    case "preparation":
      return "Preparation";
    case "review":
      return "Review";
    case "approval":
      return "Signature";
    case "filing":
      return "Filing";
    case "delivery":
      return "Delivery";
    default: {
      const exhaustive: never = id;
      return exhaustive;
    }
  }
}

function standingEdge(tone: StatusTone): string {
  switch (tone) {
    case "destructive":
      return "border-l-rose-600";
    case "warning":
      return "border-l-orange-500";
    case "progress":
      return "border-l-amber-500";
    case "attention":
      return "border-l-violet-500";
    case "info":
      return "border-l-blue-500";
    case "success":
      return "border-l-emerald-500";
    case "accent":
      return "border-l-cyan-500";
    case "neutral":
      return "";
    default: {
      const exhaustive: never = tone;
      return exhaustive;
    }
  }
}

function actionDetail(action: WorkAction): string | null {
  const text = action.description.trim();
  if (!text || text === action.title || text === "Preparation issue" || text === "Review correction") return null;
  return text;
}

export function OverviewTab({
  profileId,
  returnId,
  state,
  messages,
  authors,
  invoice,
  notice = null,
  billing = null,
  canSendInvoice = false,
  billingLocked = false,
}: {
  profileId: string;
  returnId: string;
  state: WorkflowState;
  messages: Message[];
  authors: Map<string, string>;
  invoice: { amountCents: number; status: InvoiceStatus; instructions: string } | null;
  notice?: ReactNode;
  billing?: BillingDesk | null;
  canSendInvoice?: boolean;
  billingLocked?: boolean;
}) {
  const recent = [...messages].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  const canceled = state.summary.length === 1 && state.summary[0]?.label === "Status" ? state.summary[0].value : null;
  const waitingMessages = state.summary.find((row) => row.label === "Messages" && row.value !== "Nothing waiting")?.value ?? null;
  const standing: { id: string; name: string; detail: string | null; label: string; tone: StatusTone; quiet: boolean }[] = state.stages.map((step) => {
    const quiet = step.readiness === "complete" || step.readiness === "not_started";
    return {
      id: step.id,
      name: stepName(step.id),
      detail: quiet ? null : step.detail,
      label: readinessLabel(step.readiness),
      tone: quiet ? "neutral" : readinessTone(step.readiness),
      quiet,
    };
  });
  if (waitingMessages) {
    const afterDocuments = standing.findIndex((row) => row.id === "documents");
    standing.splice(afterDocuments + 1, 0, { id: "messages", name: "Messages", detail: waitingMessages, label: "Needs you", tone: "warning", quiet: false });
  }

  return (
    <div className="grid gap-3">
      {notice}
    <div className="grid gap-3 lg:grid-cols-2">
      <section className="grid content-start gap-2 rounded-lg border p-3 lg:col-span-2">
        <h2 className="text-sm font-medium">Do this next</h2>
        {state.actions.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing is waiting on this return.</p>
        ) : (
          <ul className="grid gap-2">
            {state.actions.map((action, index) => {
              const detail = actionDetail(action);
              const variant = index === 0 ? "default" : "outline";
              return (
                <li key={action.id} className="flex items-start justify-between gap-3 rounded-lg border px-3 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium">{action.title}</p>
                      {action.blocking ? <Badge variant="destructive">Stops the return</Badge> : null}
                    </div>
                    {detail ? <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">{detail}</p> : null}
                    <p className="mt-1 text-xs text-muted-foreground">{actionContext(action)}</p>
                  </div>
                  {action.id === "payment" && action.who === "Client" && billing?.externalUrl ? (
                    <Button nativeButton={false} size="sm" variant={variant} className="shrink-0" render={<a href={billing.externalUrl} target="_blank" rel="noreferrer" />}>
                      <BillingLogo provider={billing.provider} title="" data-icon="inline-start" />
                      Open in {billing.label}
                    </Button>
                  ) : action.id === "payment" ? (
                    <InvoiceDialog
                      profileId={profileId}
                      returnId={returnId}
                      invoice={invoice}
                      billing={billing}
                      canSendInvoice={canSendInvoice}
                      locked={billingLocked}
                      trigger={
                        <Button type="button" size="sm" variant={variant} className="shrink-0">
                          {billing ? <BillingLogo provider={billing.provider} title="" data-icon="inline-start" /> : null}
                          {actionVerb(action)}
                        </Button>
                      }
                    />
                  ) : (
                    <Button nativeButton={false} size="sm" variant={variant} className="shrink-0" render={<Link href={action.href} />}>
                      {actionVerb(action)}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section className="grid content-start gap-3 rounded-lg border p-3">
        <h2 className="text-sm font-medium">Where this return stands</h2>
        {canceled ? (
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm">{canceled}</p>
            <Badge variant="destructive">Canceled</Badge>
          </div>
        ) : (
          <ul className="grid">
            {standing.map((row) => (
              <li key={row.id} className={cn("flex items-start justify-between gap-3 border-t py-2 first:border-t-0 first:pt-0", !row.quiet && "border-l-2 pl-2", !row.quiet && standingEdge(row.tone))}>
                <div className="min-w-0">
                  <p className={cn("text-sm", row.quiet && "text-muted-foreground")}>{row.name}</p>
                  {row.detail ? <p className="text-xs text-muted-foreground">{row.detail}</p> : null}
                </div>
                <Badge variant={row.tone}>{row.label}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="grid content-start gap-3 rounded-lg border p-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-medium">Recent activity</h2>
          <Button nativeButton={false} variant="outline" size="sm" render={<Link href={returnTabHref(profileId, returnId, "activity")} />}>
            View all
          </Button>
        </div>
        {recent.length === 0 ? <p className="text-sm text-muted-foreground">Nothing recorded yet.</p> : (
          <ul className="grid">
            {recent.map((entry) => {
              const described = describeActivity(entry);
              return (
                <li key={entry.id} className="grid gap-1 border-t py-2 first:border-t-0 first:pt-0">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={activityBadgeVariant(described.icon)}>{described.label}</Badge>
                    <span className="text-xs text-muted-foreground">{shortDateTime(entry.createdAt)}</span>
                  </div>
                  <p className="line-clamp-2 text-sm">{entry.body}</p>
                  <p className="text-xs text-muted-foreground">
                    {authors.get(entry.authorId) || "Team"}
                    {" · "}
                    {entry.kind === "note" ? "Team only" : "Client can see this"}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
    </div>
  );
}
