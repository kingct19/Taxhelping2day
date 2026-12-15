import { DeskChecklist, DeskIssues } from "@/components/return-workspace/desk-panel";
import { ReturnDrop } from "@/components/return-workspace/return-drop";
import { ReturnPreview } from "@/components/return-preview";
import { StageMoveForm } from "@/components/return-workspace/stage-move-form";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { deliverFinalReturn, saveReturnDesk } from "@/lib/actions";
import { deliveredReturn } from "@/lib/return-delivery";
import type { GateInput } from "@/lib/engagement";
import { reviewChecklist } from "@/lib/return-desk";
import { advanceOffer, sendBackOffer, shortDateTime } from "@/lib/return-progress";
import { getReviewReadiness, reviewBlockers } from "@/lib/return-readiness";
import type { Stage } from "@/lib/return-workflow";
import type { Message } from "@/lib/types";

type Person = { id: string; name: string; avatar: string | null };

function initials(name: string) {
  const letters = name
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return letters || "?";
}

function reviewTiming(stage: Stage): "now" | "early" | "later" {
  switch (stage) {
    case "review":
    case "approval":
      return "now";
    case "filing":
    case "delivery":
    case "renewal":
      return "later";
    case "lead":
    case "onboarding":
    case "documents":
    case "preparation":
    case "canceled":
      return "early";
    default: {
      const exhaustive: never = stage;
      return exhaustive;
    }
  }
}

export function ReviewTab({
  profileId,
  returnId,
  gate,
  teammates,
  messages,
  sentFile,
  advanceAction,
  sendBackAction,
}: {
  profileId: string;
  returnId: string;
  gate: GateInput;
  reviewer: string;
  teammates: Person[];
  messages: Message[];
  sentFile: { id: string; filename: string } | null;
  advanceAction: (data: FormData) => Promise<void>;
  sendBackAction: (data: FormData) => Promise<void>;
}) {
  const { workflow } = gate;
  const review = getReviewReadiness(gate);
  const blockers = workflow.stage === "review" ? reviewBlockers(gate) : [];
  const offer = workflow.stage === "review" || workflow.stage === "approval" ? advanceOffer(gate) : null;
  const back = workflow.stage === "review" || workflow.stage === "approval" || workflow.stage === "filing" ? sendBackOffer(gate) : null;
  const desk = saveReturnDesk.bind(null, profileId, returnId, workflow.revision);
  const checklist = reviewChecklist(gate.workflow.taxpayerType);
  const reviewPass = workflow.desk.reviewPass;
  const checked = checklist.filter((item) => workflow.desk.reviewChecks[item.key]?.done).length;
  const timing = reviewTiming(workflow.stage);
  const decisions = messages.filter((message) => message.kind === "note" && (message.body.startsWith("Review") || message.body.includes("Form 8879") || message.body.includes("Return version")));
  const canReopen = workflow.desk.reviewedVersion != null || Boolean(workflow.reviewedAt);
  const hasProblems = workflow.desk.issues.some((issue) => issue.area === "review");
  const sent = deliveredReturn(messages, returnId) !== null;

  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      <div className="grid min-w-0 content-start gap-3">
      <section className="grid gap-3 rounded-lg border p-3">
        <div>
          <h2 className="text-sm font-medium">Reviewer</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{review.detail}</p>
          <p className="mt-1 text-sm text-muted-foreground">Review {reviewPass} of 5. A failed pass returns the file to preparation with notes. Only a passed review can move on to the client signature.</p>
          {timing === "early" ? <p className="mt-1 text-sm text-muted-foreground">Submit the return from Preparation first.</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {teammates.map((person) => {
            const selected = workflow.reviewerId === person.id;
            return (
              <form key={person.id} action={desk}>
                <input type="hidden" name="intent" value="reviewer" />
                <input type="hidden" name="reviewer" value={person.id} />
                <button
                  type="submit"
                  aria-pressed={selected}
                  className={selected
                    ? "inline-flex items-center gap-2 rounded-full border border-primary bg-primary/10 px-2.5 py-1 text-sm"
                    : "inline-flex items-center gap-2 rounded-full border border-border px-2.5 py-1 text-sm hover:bg-muted"}
                >
                  <Avatar size="sm">
                    {person.avatar ? <AvatarImage src={person.avatar} alt="" /> : null}
                    <AvatarFallback>{initials(person.name)}</AvatarFallback>
                  </Avatar>
                  {person.name}
                </button>
              </form>
            );
          })}
          {workflow.reviewerId ? (
            <form action={desk}>
              <input type="hidden" name="intent" value="reviewer" />
              <input type="hidden" name="reviewer" value="" />
              <Button type="submit" variant="outline" size="sm">Clear</Button>
            </form>
          ) : null}
        </div>
      </section>
      <section className="grid gap-3 rounded-lg border p-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-medium">Checklist</h2>
          <p className="text-xs text-muted-foreground">{checked} of {checklist.length} checked · version {workflow.returnVersion}</p>
        </div>
        <DeskChecklist
          profileId={profileId}
          returnId={returnId}
          revision={workflow.revision}
          area="review"
          items={checklist}
          saved={workflow.desk.reviewChecks}
        />
      </section>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
      {timing === "early" ? null : (
      <section className="grid gap-3 rounded-lg border p-3">
        <h2 className="text-sm font-medium">{workflow.stage === "approval" ? "Move to filing" : "Approve or send back"}</h2>
        {timing === "later" && !back ? (
          <p className="text-sm text-muted-foreground">This return is already past review.</p>
        ) : null}
        {timing === "now" && blockers.length > 0 ? (
          <div className="grid gap-1">
            <p className="text-sm text-muted-foreground">Finish these first.</p>
            <ul className="grid gap-1 text-sm">
              {blockers.map((line) => <li key={line}>{line}</li>)}
            </ul>
          </div>
        ) : null}
        {timing === "now" && offer && blockers.length === 0 ? (
          <StageMoveForm action={advanceAction} needsNote={offer.needsNote} optionalNote={false} label={offer.label} />
        ) : null}
        {timing === "now" && !offer && blockers.length === 0 ? (
          <p className="text-sm text-muted-foreground">Finish the open review items. This decision stays on version {workflow.returnVersion}.</p>
        ) : null}
        {back || canReopen ? (
          <div className="grid gap-3 border-t pt-3">
            {back ? (
              <form action={sendBackAction} className="flex flex-wrap items-end gap-2">
                <label className="grid min-w-48 flex-1 gap-1">
                  <span className="text-xs font-medium text-muted-foreground">What has to change</span>
                  <Input name="reason" required maxLength={500} placeholder="What has to change?" />
                </label>
                <Button type="submit" size="sm" variant="outline">{back.label}</Button>
              </form>
            ) : null}
            {canReopen ? (
              <form action={desk}>
                <input type="hidden" name="intent" value="reopen-review" />
                <Button type="submit" variant="outline" size="sm">Reopen review</Button>
              </form>
            ) : null}
          </div>
        ) : null}
      </section>
      )}
      {timing === "early" ? null : (
        <section className="flex flex-col gap-3 rounded-lg border p-3">
          <h2 className="text-sm font-medium">Send the finished return</h2>
          <p className="text-sm text-muted-foreground">Upload the finalized return. The client reviews and approves it in their portal.</p>
          {sentFile ? <ReturnPreview name={sentFile.filename} src={`/files/documents/${sentFile.id}?preview=1`} downloadHref={`/files/documents/${sentFile.id}`} /> : null}
          <ReturnDrop action={deliverFinalReturn.bind(null, profileId, returnId)} compact={sent} />
        </section>
      )}
      {timing !== "early" || hasProblems ? (
        <section className="grid gap-2 rounded-lg border p-3">
          <h2 className="text-sm font-medium">Problems</h2>
          <DeskIssues
            profileId={profileId}
            returnId={returnId}
            revision={workflow.revision}
            area="review"
            issues={workflow.desk.issues}
            teammates={teammates}
          />
        </section>
      ) : null}
      {decisions.length > 0 ? (
        <section className="grid gap-2 rounded-lg border p-3">
          <h2 className="text-sm font-medium">Review notes</h2>
          <ul className="grid">
            {decisions.slice(-6).map((entry) => (
              <li key={entry.id} className="grid gap-0.5 border-t py-2 first:border-t-0 first:pt-0">
                <span className="text-xs text-muted-foreground">{shortDateTime(entry.createdAt)}</span>
                <span className="text-sm">{entry.body}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      </div>
    </div>
  );
}
