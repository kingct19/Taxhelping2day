"use client";

import { stepDescriptionClass, stepIndicatorClass, stepTextClass } from "@/components/step-appearance";
import { Stepper, StepperDescription, StepperIndicator, StepperItem, StepperLabel, StepperList, StepperTrigger } from "@/components/ui/stepper";
import { useMediaQuery } from "@/hooks/use-media-query";
import { clientStageLabel, type ClientStage, type ClientStepReadiness } from "@/lib/client-home";
import { Clock } from "@/lib/icons";
import { readinessLabel } from "@/lib/return-readiness";
import { stepMark } from "@/lib/status-tone";

export function StageChecklist({ steps, focus }: { steps: ClientStepReadiness[]; focus: ClientStage }) {
  const track = steps.map((step) => ({ value: step.id }));
  const focusIndex = steps.findIndex((step) => step.id === focus);
  const narrow = useMediaQuery("(max-width: 767px)");

  return (
    <Stepper value={focus} steps={track} orientation={narrow ? "vertical" : "horizontal"} className="gap-0">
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
  );
}
