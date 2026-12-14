"use client";

import { stepDescriptionClass, stepIndicatorClass, stepTextClass } from "@/components/step-appearance";
import { Stepper, StepperDescription, StepperIndicator, StepperItem, StepperLabel, StepperList, StepperTrigger } from "@/components/ui/stepper";
import { clientStageLabel, type ClientStage, type ClientStepReadiness } from "@/lib/client-home";
import { Clock } from "@/lib/icons";
import { readinessLabel } from "@/lib/return-readiness";
import { stepMark } from "@/lib/status-tone";
import { cn } from "@/lib/utils";

function MobileProgress({ steps, focus }: { steps: ClientStepReadiness[]; focus: ClientStage }) {
  const focusIndex = steps.findIndex((step) => step.id === focus);
  const current = steps[focusIndex] ?? steps[0];
  if (!current) return null;
  const mark = stepMark(current.id, current.readiness);
  const waiting = steps.filter((step) => step.id !== current.id && stepMark(step.id, step.readiness) === "needs_you");

  return (
    <div className="grid min-w-0 gap-3">
      <div>
        <p className={cn("text-sm font-medium", stepTextClass(mark))}>{current.label ?? clientStageLabel(current.id)}</p>
        <p className={cn("text-xs text-muted-foreground", stepDescriptionClass(mark))}>{readinessLabel(current.readiness)}</p>
      </div>
      {waiting.map((step) => (
        <p key={step.id} className="text-xs font-medium text-orange-800 dark:text-orange-200">
          {step.label ?? clientStageLabel(step.id)} · {readinessLabel(step.readiness)}
        </p>
      ))}
      <ol className="flex w-full min-w-0 items-center" aria-label="Return progress">
        {steps.map((step, index) => {
          const stepState = stepMark(step.id, step.readiness);
          const passed = stepState === "done" && focusIndex >= 0 && index < focusIndex;
          const last = index === steps.length - 1;
          return (
            <li key={step.id} className={cn("flex min-w-0 items-center", !last && "flex-1")}>
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold text-muted-foreground",
                  stepIndicatorClass(stepState),
                )}
              >
                {index + 1}
              </span>
              {last ? null : (
                <svg viewBox="0 0 100 2" preserveAspectRatio="none" className="block h-px w-0 min-w-0 flex-1" aria-hidden="true">
                  <line x1="0" y1="1" x2="100" y2="1" strokeWidth="1.5" vectorEffect="non-scaling-stroke" className={passed ? "stroke-primary" : "stroke-border"} />
                </svg>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function StageChecklist({ steps, focus }: { steps: ClientStepReadiness[]; focus: ClientStage }) {
  const track = steps.map((step) => ({ value: step.id }));
  const focusIndex = steps.findIndex((step) => step.id === focus);

  return (
    <>
    <div className="md:hidden">
      <MobileProgress steps={steps} focus={focus} />
    </div>
    <Stepper value={focus} steps={track} orientation="horizontal" className="hidden gap-0 md:flex">
      <StepperList aria-label="Return progress" className="pb-0">
        {steps.map((step, index) => {
          const mark = stepMark(step.id, step.readiness);
          const passed = mark === "done" && focusIndex >= 0 && index < focusIndex;
          return (
            <StepperItem key={step.id} value={step.id} completed={passed} error={mark === "blocked"} defaultTrigger={false}>
              <StepperTrigger onClick={(event) => event.preventDefault()} className={stepTextClass(mark)}>
                <StepperIndicator className={stepIndicatorClass(mark)}>
                  {mark === "done" || passed ? "✓" : mark === "blocked" ? "!" : mark === "waiting" ? <Clock /> : index + 1}
                </StepperIndicator>
                <span className="grid gap-0.5">
                  <StepperLabel>{step.label ?? clientStageLabel(step.id)}</StepperLabel>
                  <StepperDescription className={stepDescriptionClass(mark)}>{readinessLabel(step.readiness)}</StepperDescription>
                </span>
              </StepperTrigger>
            </StepperItem>
          );
        })}
      </StepperList>
    </Stepper>
    </>
  );
}
