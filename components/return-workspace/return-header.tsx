import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ReturnActions } from "@/components/return-workspace/return-actions";
import { ServiceWorkPanel } from "@/components/portal/service-work-panel";
import { shortDate } from "@/lib/return-progress";
import { readinessLabel, type Readiness } from "@/lib/return-readiness";
import { engagementHasTaxReturn, stages, type Stage, type WaitingOn } from "@/lib/return-workflow";
import { readinessTone } from "@/lib/status-tone";
import { serviceWorkDetail, serviceWorkStateLabel, serviceWorkTone, type ServiceChoices, type ServiceWorkId, type ServiceWorkState } from "@/lib/return-desk";
import type { Invoice, LeadSource, ServiceLine } from "@/lib/types";

type Person = { id: string; name: string };
type Face = { name: string; avatar: string | null };
type FormAction = (data: FormData) => Promise<void>;

function initials(name: string) {
  const letters = name
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return letters || "?";
}

function PersonFace({ person }: { person: Face }) {
  if (person.name === "Unassigned") return person.name;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Avatar size="sm">
        {person.avatar ? <AvatarImage src={person.avatar} alt="" /> : null}
        <AvatarFallback>{initials(person.name)}</AvatarFallback>
      </Avatar>
      {person.name}
    </span>
  );
}

function waitingLabel(waiting: Exclude<WaitingOn, null>): string {
  switch (waiting) {
    case "staff":
      return "On you";
    case "client":
      return "On the client";
    default: {
      const exhaustive: never = waiting;
      return exhaustive;
    }
  }
}

export function ReturnHeader({
  clientName,
  avatar = null,
  yearLabel,
  email,
  preparer,
  reviewer,
  due,
  stage,
  waitingOn,
  assignAction,
  advanceAction,
  advanceLabel,
  advanceNeedsNote,
  sendBackAction,
  sendBackLabel,
  openYearAction,
  contactHref,
  teammates,
  ownerId,
  nextAction,
  readiness,
  profileId,
  returnId,
  revision,
  source,
  services,
  serviceChoices,
  invoice,
  quickBooks = false,
  quickBooksHref = null,
  canSendInvoice = false,
  work = [],
  workAction,
}: {
  clientName: string;
  avatar?: string | null;
  yearLabel: string;
  email: string;
  preparer: Face;
  reviewer: Face;
  due: string | null;
  stage: Stage;
  waitingOn: WaitingOn;
  assignAction: FormAction;
  advanceAction: FormAction | null;
  advanceLabel: string | null;
  advanceNeedsNote: boolean;
  sendBackAction: FormAction | null;
  sendBackLabel: string | null;
  openYearAction: FormAction | null;
  contactHref: string;
  teammates: Person[];
  ownerId: string;
  nextAction: string;
  readiness: Readiness;
  profileId: string;
  returnId: string;
  revision: number;
  source: LeadSource;
  services: ServiceLine[];
  serviceChoices: ServiceChoices;
  invoice: Invoice | null;
  quickBooks?: boolean;
  quickBooksHref?: string | null;
  canSendInvoice?: boolean;
  work?: { id: ServiceWorkId; label: string; state: ServiceWorkState }[];
  workAction?: FormAction;
}) {
  return (
    <header className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        <Avatar size="lg">
          {avatar ? <AvatarImage src={avatar} alt="" /> : null}
          <AvatarFallback>{initials(clientName)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">{clientName}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {yearLabel}
            {email ? ` · ${email}` : ""}
          </p>
          <dl className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm leading-none">
            <div className="flex h-6 items-center gap-1.5">
              <dt className="text-muted-foreground">Preparer</dt>
              <dd className="flex items-center"><PersonFace person={preparer} /></dd>
            </div>
            <div className="flex h-6 items-center gap-1.5">
              <dt className="text-muted-foreground">Reviewer</dt>
              <dd className="flex items-center"><PersonFace person={reviewer} /></dd>
            </div>
            <div className="flex h-6 items-center gap-1.5">
              <dt className="text-muted-foreground">Due</dt>
              <dd>{due ? shortDate(due) : "No due date"}</dd>
            </div>
          </dl>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="neutral">{stages[stage]}</Badge>
        <Badge variant={readinessTone(readiness)}>{readinessLabel(readiness)}</Badge>
        {waitingOn ? <Badge variant={waitingOn === "staff" ? "warning" : "info"}>{waitingLabel(waitingOn)}</Badge> : null}
        <ReturnActions
          assignAction={assignAction}
          advanceAction={advanceAction}
          advanceLabel={advanceLabel}
          advanceNeedsNote={advanceNeedsNote}
          sendBackAction={sendBackAction}
          sendBackLabel={sendBackLabel}
          openYearAction={openYearAction}
          contactHref={contactHref}
          teammates={teammates}
          owner={ownerId}
          due={due ?? ""}
          nextAction={nextAction}
          profileId={profileId}
          returnId={returnId}
          revision={revision}
          source={source}
          services={services}
          serviceChoices={serviceChoices}
          invoice={invoice}
          quickBooks={quickBooks}
          quickBooksHref={quickBooksHref}
          canSendInvoice={canSendInvoice}
        />
      </div>
      </div>
      {work.length > 0 && workAction ? (
        <ServiceWorkPanel
          audience="staff"
          taxReturn={engagementHasTaxReturn(services)}
          action={workAction}
          items={work.map((item) => ({
            id: item.id,
            label: item.label,
            status: serviceWorkStateLabel(item.state),
            detail: serviceWorkDetail(item.state),
            tone: serviceWorkTone(item.state),
            state: item.state,
          }))}
        />
      ) : null}
    </header>
  );
}
