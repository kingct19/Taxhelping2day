import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { HeaderFacts } from "@/components/return-workspace/header-facts";
import { ReturnActions } from "@/components/return-workspace/return-actions";
import { ReturnTags } from "@/components/return-workspace/return-tags";
import { readinessLabel, type Readiness } from "@/lib/return-readiness";
import { stages, type Stage, type WaitingOn } from "@/lib/return-workflow";
import { readinessTone } from "@/lib/status-tone";
import type { ServiceChoices } from "@/lib/return-desk";
import type { FirmTag } from "@/lib/automations";
import type { Invoice, LeadSource, ServiceLine } from "@/lib/types";
import type { BillingDesk } from "@/lib/integrations/invoicing-provider";

type Person = { id: string; name: string };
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
  reviewerId,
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
  billing = null,
  canSendInvoice = false,
  billingLocked = false,
  appliedTags,
  tagCatalog,
}: {
  clientName: string;
  avatar?: string | null;
  yearLabel: string;
  email: string;
  reviewerId: string;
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
  billing?: BillingDesk | null;
  canSendInvoice?: boolean;
  billingLocked?: boolean;
  appliedTags: FirmTag[];
  tagCatalog: FirmTag[];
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
          <HeaderFacts
            teammates={teammates}
            ownerId={ownerId}
            reviewerId={reviewerId}
            due={due ?? ""}
            nextAction={nextAction}
            returnHref={`/returns/${profileId}/${returnId}`}
            revision={revision}
            action={assignAction}
          >
            <ReturnTags returnId={returnId} applied={appliedTags} catalog={tagCatalog} />
          </HeaderFacts>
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
          billing={billing}
          canSendInvoice={canSendInvoice}
          billingLocked={billingLocked}
        />
      </div>
      </div>
    </header>
  );
}
