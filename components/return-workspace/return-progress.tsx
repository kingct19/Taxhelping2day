import Link from "next/link";
import { InvoiceDialog } from "@/components/return-workspace/invoice-dialog";
import { LinkPendingMark } from "@/components/ui/button";
import { Stepper, StepperDescription, StepperIndicator, StepperItem, StepperLabel, StepperList, StepperTrigger } from "@/components/ui/stepper";
import { Clock } from "@/lib/icons";
import { readinessLabel, type Readiness, type StageReadiness } from "@/lib/return-readiness";
import { returnTabHref } from "@/lib/return-progress";
import type { Stage } from "@/lib/return-workflow";
import type { InvoiceStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

function activeStepId(steps: StageReadiness[], operational: Stage): string | null {
  switch (operational) {
    case "canceled":
    case "lead":
    case "onboarding":
      return null;
    case "renewal":
      return "delivery";
    case "documents": {
      const intake = steps.find((step) => step.id === "letter");
      const documents = steps.find((step) => step.id === "documents");
      const payment = steps.find((step) => step.id === "payment");
      if (intake && intake.readiness !== "complete") return "letter";
      if (documents && documents.readiness !== "complete") return "documents";
      if (payment && payment.readiness !== "complete") return "payment";
      return documents?.id ?? "letter";
    }
    case "preparation":
    case "review":
    case "approval":
    case "filing":
    case "delivery":
      return steps.find((step) => step.stage === operational)?.id ?? null;
    default: {
      const exhaustive: never = operational;
      return exhaustive;
    }
  }
}

function isProblem(readiness: Readiness): boolean {
  switch (readiness) {
    case "blocked":
    case "needs_attention":
      return true;
    case "not_started":
    case "in_progress":
    case "complete":
    case "unknown":
      return false;
    default: {
      const exhaustive: never = readiness;
      return exhaustive;
    }
  }
}

export function ReturnProgress({
  steps,
  operational,
  profileId,
  returnId,
  invoice,
  quickBooks = false,
  quickBooksHref = null,
  canSendInvoice = false,
}: {
  steps: StageReadiness[];
  operational: Stage;
  profileId: string;
  returnId: string;
  invoice: { amountCents: number; status: InvoiceStatus; instructions: string } | null;
  quickBooks?: boolean;
  quickBooksHref?: string | null;
  canSendInvoice?: boolean;
}) {
  if (operational === "canceled") {
    return (
      <div className="rounded-lg border px-3 py-3">
        <p className="text-sm font-medium">Canceled</p>
        <p className="text-sm text-muted-foreground">This return is no longer moving through Documents, Preparation, Review, Authorization, Filing, or Delivery.</p>
      </div>
    );
  }

  const currentId = activeStepId(steps, operational);
  const currentIndex = steps.findIndex((step) => step.id === currentId);
  const track = steps.map((step) => ({ value: step.id }));
  const stepperSteps = currentIndex >= 0 ? track : [{ value: "before" }, ...track];
  const stepperValue = currentIndex >= 0 ? steps[currentIndex].id : "before";

  return (
    <Stepper value={stepperValue} steps={stepperSteps} orientation="horizontal" className="gap-0">
      <StepperList aria-label="Return progress" className="pb-0">
        {steps.map((step, index) => {
          const problem = isProblem(step.readiness);
          const finished = step.readiness === "complete";
          const passed = finished && currentIndex >= 0 && index < currentIndex;
          const waitingOnPayment = step.id === "payment" && step.readiness === "in_progress";
          const doneMark = "border-emerald-600/20 bg-emerald-500/15 text-emerald-900 shadow-none group-hover:border-emerald-600/30 group-data-[state=completed]:border-emerald-600/20 group-data-[state=completed]:bg-emerald-500/15 group-data-[state=completed]:text-emerald-900 group-data-[position=previous]:text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-400/25 dark:text-emerald-200 dark:group-data-[state=completed]:border-emerald-400/30 dark:group-data-[state=completed]:bg-emerald-400/25 dark:group-data-[state=completed]:text-emerald-200 dark:group-data-[position=previous]:text-emerald-200";
          const problemMark = "border-rose-700/20 bg-rose-500/15 text-rose-900 shadow-none group-hover:border-rose-700/30 group-data-[state=error]:border-rose-700/20 group-data-[state=error]:bg-rose-500/15 group-data-[state=error]:text-rose-900 dark:border-rose-300/25 dark:bg-rose-400/20 dark:text-rose-100 dark:group-data-[state=error]:border-rose-300/25 dark:group-data-[state=error]:bg-rose-400/20 dark:group-data-[state=error]:text-rose-100";
          const problemText = "data-[state=error]:text-rose-900 hover:data-[state=error]:text-rose-950 dark:data-[state=error]:text-rose-200 dark:hover:data-[state=error]:text-rose-100";
          const body = (
            <>
              <StepperIndicator
                className={finished ? doneMark : problem ? problemMark : waitingOnPayment ? "border-sky-300 bg-sky-200 text-sky-900 group-hover:border-sky-400 dark:border-sky-400 dark:bg-sky-400/25 dark:text-sky-100" : undefined}
              >
                {finished || passed ? "✓" : problem ? "!" : waitingOnPayment ? <Clock /> : index + 1}
              </StepperIndicator>
              <span className="grid gap-0.5">
                <StepperLabel>{step.label}</StepperLabel>
                <StepperDescription className={cn(problem && "text-rose-800/80 dark:text-rose-200/80", waitingOnPayment && "text-sky-700 dark:text-sky-200")}>{readinessLabel(step.readiness)}</StepperDescription>
              </span>
            </>
          );
          return (
            <StepperItem key={step.id} value={step.id} completed={passed} error={problem} defaultTrigger={false}>
              {step.id === "payment" ? (
                <InvoiceDialog
                  profileId={profileId}
                  returnId={returnId}
                  invoice={invoice}
                  quickBooks={quickBooks}
                  quickBooksHref={quickBooksHref}
                  canSendInvoice={canSendInvoice}
                  trigger={<StepperTrigger type="button" className={cn(problem && problemText, waitingOnPayment && "text-sky-800 hover:text-sky-800 dark:text-sky-200 dark:hover:text-sky-200")}>{body}</StepperTrigger>}
                />
              ) : (
                <StepperTrigger asChild className={problem ? problemText : undefined}>
                  <Link href={returnTabHref(profileId, returnId, step.tab)} scroll={false}>
                    {body}
                    <LinkPendingMark />
                  </Link>
                </StepperTrigger>
              )}
            </StepperItem>
          );
        })}
      </StepperList>
    </Stepper>
  );
}
