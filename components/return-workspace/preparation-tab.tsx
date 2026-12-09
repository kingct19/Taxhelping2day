import Link from "next/link";
import { DeskChecklist, DeskIssues } from "@/components/return-workspace/desk-panel";
import { StageMoveForm } from "@/components/return-workspace/stage-move-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { recordIntakeReview, saveReturnDesk, saveReturnFigures } from "@/lib/actions";
import type { GateInput } from "@/lib/engagement";
import type { DocumentEntry } from "@/lib/return-documents";
import { advanceOffer, blockerLines, formatDollars, returnFieldClass, returnTabHref } from "@/lib/return-progress";
import { preparerIdentity, taxSlayerSteps } from "@/lib/preparer-guide";
import { preparationChecklist } from "@/lib/return-desk";
import { getPreparationReadiness, preparationBlockers } from "@/lib/return-readiness";
import { stages } from "@/lib/return-workflow";

type Person = { id: string; name: string };

export function PreparationTab({
  profileId,
  returnId,
  gate,
  files,
  teammates,
  advanceAction,
}: {
  profileId: string;
  returnId: string;
  gate: GateInput;
  preparer: string;
  files: DocumentEntry[];
  teammates: Person[];
  advanceAction: (data: FormData) => Promise<void>;
}) {
  const { workflow } = gate;
  const note = recordIntakeReview.bind(null, profileId, returnId);
  const software = saveReturnDesk.bind(null, profileId, returnId, workflow.revision);
  const readiness = getPreparationReadiness(gate);
  const blockers = workflow.stage === "preparation" ? preparationBlockers(gate) : [];
  const offer = workflow.stage === "preparation" ? advanceOffer(gate) : null;
  const workpapers = files.filter((file) => file.group === "workpaper" && file.downloadHref);
  const checklist = preparationChecklist(gate.workflow.taxpayerType);
  const checked = checklist.filter((item) => workflow.desk.preparationChecks[item.key]?.done).length;
  const needed = checklist.filter((item) => item.required && !workflow.desk.preparationChecks[item.key]?.done);
  const otherBlockers = blockers.filter((line) => !line.startsWith("Check off "));
  const ready = workflow.stage === "preparation" && Boolean(offer) && blockers.length === 0;

  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      <div className="grid content-start gap-3">
      <section className="grid gap-3 rounded-lg border p-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-medium">Checklist</h2>
          <Badge variant={needed.length === 0 && checked > 0 ? "success" : "neutral"}>{checked} of {checklist.length}</Badge>
        </div>
        {readiness.readiness !== "in_progress" && readiness.readiness !== "not_started" ? (
          <p className="text-sm text-muted-foreground">{readiness.detail}</p>
        ) : null}
        <DeskChecklist
          profileId={profileId}
          returnId={returnId}
          revision={workflow.revision}
          area="preparation"
          items={checklist}
          saved={workflow.desk.preparationChecks}
        />
      </section>
      <section className="grid gap-3 rounded-lg border p-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-medium">Submit for review</h2>
          {workflow.stage === "preparation" ? (
            <Badge variant={ready ? "success" : "warning"}>{ready ? "Ready" : `${needed.length + otherBlockers.length} left`}</Badge>
          ) : null}
        </div>
        {workflow.stage === "preparation" && needed.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5">
            {needed.map((item) => (
              <li key={item.key} className="inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs">
                <span aria-hidden className="size-3 shrink-0 rounded-[3px] border border-input" />
                {item.label}
              </li>
            ))}
          </ul>
        ) : null}
        {workflow.stage === "preparation" && otherBlockers.length > 0 ? (
          <ul className="grid gap-1 text-sm text-muted-foreground">
            {otherBlockers.map((line) => <li key={line}>{line}</li>)}
          </ul>
        ) : null}
        {ready && offer ? (
          <StageMoveForm action={advanceAction} needsNote={offer.needsNote} optionalNote={false} label="Submit for review" />
        ) : null}
        {workflow.stage === "preparation" && !offer && blockers.length === 0 ? (
          <p className="text-sm text-muted-foreground">{blockerLines(gate)[0] ?? "This return cannot move to review yet."}</p>
        ) : null}
        {workflow.stage !== "preparation" ? (
          <div className="grid gap-2">
            <p className="text-sm text-muted-foreground">This return is in {stages[workflow.stage].toLowerCase()}.</p>
            <Button nativeButton={false} variant="outline" size="sm" className="w-fit" render={<Link href={returnTabHref(profileId, returnId, "overview")} />}>
              Back to overview
            </Button>
          </div>
        ) : null}
      </section>
      </div>
      <div className="grid content-start gap-3">
      <section className="grid gap-4 rounded-lg border p-3">
        <h2 className="text-sm font-medium">In the tax software</h2>
        <div className="grid gap-2 text-sm text-muted-foreground">
          <p>Do not transmit a return to the IRS. A passed review goes to the client for signature. The firm e-files only after that signature and a paid invoice.</p>
          {gate.workflow.taxpayerType === "individual" ? (
            <>
              <p>Individual returns are prepared in TaxSlayer. {preparerIdentity.ero}, EFIN {preparerIdentity.efin}. ERO PIN {preparerIdentity.eroPin}. {preparerIdentity.representative}, {preparerIdentity.phone}.</p>
              <ol className="grid list-decimal gap-1 pl-4">
                {taxSlayerSteps.map((step) => <li key={step}>{step}</li>)}
              </ol>
            </>
          ) : (
            <p>Business returns are prepared in Drake Online. The same rule applies: mark the file ready for review and do not transmit it.</p>
          )}
          <p>This return is on review pass {workflow.desk.reviewPass} of 5. A failed review comes back here with notes.</p>
        </div>
        <form action={software} className="grid gap-3">
          <input type="hidden" name="intent" value="software" />
          <div className="grid gap-3">
            <label className="grid gap-1">
              <span className="text-xs font-medium text-muted-foreground">Software</span>
              <Input name="softwareName" maxLength={80} defaultValue={workflow.desk.softwareName} placeholder="Drake, TaxSlayer…" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-medium text-muted-foreground">Return reference</span>
              <Input name="softwareReference" maxLength={80} defaultValue={workflow.desk.softwareReference} placeholder="Internal reference" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-medium text-muted-foreground">Status there</span>
              <Input name="softwareStatus" maxLength={80} defaultValue={workflow.desk.softwareStatus} placeholder="In progress" />
            </label>
          </div>
          <Button type="submit" size="sm" className="w-fit">Save</Button>
        </form>
        <form action={saveReturnFigures.bind(null, profileId, returnId, workflow.revision)} className="grid gap-3 border-t pt-3">
          <div className="grid gap-3">
            <label className="grid gap-1 text-sm">
              AGI
              <Input name="agi" inputMode="decimal" defaultValue={workflow.desk.agiCents == null ? "" : formatDollars(workflow.desk.agiCents)} placeholder="0.00" />
            </label>
            <label className="grid gap-1 text-sm">
              Federal result
              <select className={returnFieldClass} name="direction" defaultValue={workflow.desk.federalDirection ?? ""}>
                <option value="">Not entered</option>
                <option value="refund">Refund</option>
                <option value="due">Balance due</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              Federal amount
              <Input name="federal" inputMode="decimal" defaultValue={workflow.desk.federalCents == null ? "" : formatDollars(workflow.desk.federalCents)} placeholder="0.00" />
            </label>
          </div>
          <Button className="w-fit" type="submit" size="sm">Save figures</Button>
        </form>
      </section>
      <section className="grid gap-2 rounded-lg border p-3">
        <h2 className="text-sm font-medium">Problems</h2>
        <DeskIssues
          profileId={profileId}
          returnId={returnId}
          revision={workflow.revision}
          area="preparation"
          issues={workflow.desk.issues}
          teammates={teammates}
        />
      </section>
      <section className="grid gap-2 rounded-lg border p-3">
        <h2 className="text-sm font-medium">Workpapers</h2>
        {workpapers.length === 0 ? <p className="text-sm text-muted-foreground">None yet. Client documents stay in Documents.</p> : (
          <ul className="grid">
            {workpapers.map((file) => (
              <li key={file.id} className="flex items-center justify-between gap-3 border-t py-2 first:border-t-0 first:pt-0">
                <span className="min-w-0 truncate text-sm">{file.label}</span>
                <Button nativeButton={false} variant="outline" size="sm" className="shrink-0" render={<a href={file.downloadHref ?? "#"} />}>Download</Button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <form action={note} className="grid gap-3 rounded-lg border p-3">
        <div>
          <h2 className="text-sm font-medium">Note for the next preparer</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Only the firm sees this.</p>
        </div>
        <Textarea id="prep-note" name="detail" required maxLength={1000} placeholder="What should they know?" rows={2} aria-label="Note" />
        <Button className="w-fit" type="submit" name="action" value="note" size="sm">Save note</Button>
      </form>
      </div>
    </div>
  );
}
