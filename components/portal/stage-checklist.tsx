"use client";

import { Stepper, StepperDescription, StepperIndicator, StepperItem, StepperLabel, StepperList, StepperTrigger } from "@/components/ui/stepper";
import { clientStageLabel, type ClientStage, type ClientStepReadiness } from "@/lib/client-home";
import { Clock } from "@/lib/icons";
import { readinessLabel, type Readiness } from "@/lib/return-readiness";
import { cn } from "@/lib/utils";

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

const doneMark = "border-emerald-600/20 bg-emerald-500/15 text-emerald-900 shadow-none group-hover:border-emerald-600/30 group-data-[state=completed]:border-emerald-600/20 group-data-[state=completed]:bg-emerald-500/15 group-data-[state=completed]:text-emerald-900 group-data-[position=previous]:text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-400/25 dark:text-emerald-200 dark:group-data-[state=completed]:border-emerald-400/30 dark:group-data-[state=completed]:bg-emerald-400/25 dark:group-data-[state=completed]:text-emerald-200 dark:group-data-[position=previous]:text-emerald-200";
const waitingMark = "border-sky-300 bg-sky-200 text-sky-900 group-hover:border-sky-400 dark:border-sky-400 dark:bg-sky-400/25 dark:text-sky-100";

export function StageChecklist({ steps, focus }: { steps: ClientStepReadiness[]; focus: ClientStage }) {
  const track = steps.map((step) => ({ value: step.id }));
  const focusIndex = steps.findIndex((step) => step.id === focus);

  return (
    <Stepper value={focus} steps={track} orientation="horizontal" className="gap-0">
      <StepperList aria-label="Return progress" className="pb-0">
        {steps.map((step, index) => {
          const finished = step.readiness === "complete";
          const waitingOnPayment = step.id === "payment" && step.readiness === "in_progress";
          const problem = isProblem(step.readiness);
          const passed = finished && focusIndex >= 0 && index < focusIndex;
          return (
            <StepperItem key={step.id} value={step.id} completed={passed} error={problem} defaultTrigger={false}>
              <StepperTrigger onClick={(event) => event.preventDefault()} className={waitingOnPayment ? "text-sky-800 hover:text-sky-800 dark:text-sky-200 dark:hover:text-sky-200" : undefined}>
                <StepperIndicator className={finished ? doneMark : waitingOnPayment ? waitingMark : undefined}>
                  {finished || passed ? "✓" : problem ? "!" : waitingOnPayment ? <Clock /> : index + 1}
                </StepperIndicator>
                <span className="grid gap-0.5">
                  <StepperLabel>{clientStageLabel(step.id)}</StepperLabel>
                  <StepperDescription className={cn(problem && "text-rose-800/80 dark:text-rose-200/80", waitingOnPayment && "text-sky-700 dark:text-sky-200")}>{readinessLabel(step.readiness)}</StepperDescription>
                </span>
              </StepperTrigger>
            </StepperItem>
          );
        })}
      </StepperList>
    </Stepper>
  );
}
