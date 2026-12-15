import Link from "next/link";
import { InvoiceDialog } from "@/components/return-workspace/invoice-dialog";
import { stepDescriptionClass, stepIndicatorClass, stepTextClass } from "@/components/step-appearance";
import { LinkPendingMark } from "@/components/ui/button";
import { Stepper, StepperDescription, StepperIndicator, StepperItem, StepperLabel, StepperList, StepperTrigger } from "@/components/ui/stepper";
import { Clock } from "@/lib/icons";
import { readinessLabel, type StageReadiness } from "@/lib/return-readiness";
import { returnTabHref } from "@/lib/return-progress";
import { stepMark } from "@/lib/status-tone";
import type { Stage } from "@/lib/return-workflow";
import type { InvoiceStatus } from "@/lib/types";
import type { BillingDesk } from "@/lib/integrations/invoicing-provider";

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

export function ReturnProgress({
  steps,
  operational,
  profileId,
  returnId,
  invoice,
  billing = null,
  canSendInvoice = false,
  billingLocked = false,
}: {
  steps: StageReadiness[];
  operational: Stage;
  profileId: string;
  returnId: string;
  invoice: { amountCents: number; status: InvoiceStatus; instructions: string } | null;
  billing?: BillingDesk | null;
  canSendInvoice?: boolean;
  billingLocked?: boolean;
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
          const mark = stepMark(step.id, step.readiness);
          const passed = mark === "done" && currentIndex >= 0 && index < currentIndex;
          const text = stepTextClass(mark);
          const body = (
            <>
              <StepperIndicator className={stepIndicatorClass(mark)}>
                {mark === "done" || passed ? "✓" : mark === "blocked" ? "!" : mark === "waiting" ? <Clock /> : index + 1}
              </StepperIndicator>
              <span className="grid gap-0.5">
                <StepperLabel>{step.label}</StepperLabel>
                <StepperDescription className={stepDescriptionClass(mark)}>{readinessLabel(step.readiness)}</StepperDescription>
              </span>
            </>
          );
          return (
            <StepperItem key={step.id} value={step.id} completed={passed} error={mark === "blocked"} defaultTrigger={false}>
              {step.id === "payment" ? (
                <InvoiceDialog
                  profileId={profileId}
                  returnId={returnId}
                  invoice={invoice}
                  billing={billing}
                  canSendInvoice={canSendInvoice}
                  locked={billingLocked}
                  trigger={<StepperTrigger type="button" className={text}>{body}</StepperTrigger>}
                />
              ) : (
                <StepperTrigger asChild className={text}>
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
