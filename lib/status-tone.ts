import type { Readiness } from "@/lib/return-readiness";
import type { Stage } from "@/lib/return-workflow";
import type { FilingStatus, RequestState } from "@/lib/types";

export type StatusTone = "info" | "progress" | "warning" | "attention" | "accent" | "success" | "neutral" | "destructive";

export function readinessTone(readiness: Readiness): StatusTone {
  switch (readiness) {
    case "blocked":
      return "destructive";
    case "needs_attention":
      return "warning";
    case "in_progress":
      return "progress";
    case "unknown":
      return "attention";
    case "not_started":
      return "neutral";
    case "complete":
      return "success";
    default: {
      const exhaustive: never = readiness;
      return exhaustive;
    }
  }
}

export type StepMark = "blocked" | "needs_you" | "progress" | "waiting" | "done" | "plain";

export function stepMark(stepId: string, readiness: Readiness): StepMark {
  switch (readiness) {
    case "complete":
      return "done";
    case "blocked":
      return "blocked";
    case "needs_attention":
      return "needs_you";
    case "in_progress":
      return stepId === "payment" ? "waiting" : "progress";
    case "not_started":
    case "unknown":
      return "plain";
    default: {
      const exhaustive: never = readiness;
      return exhaustive;
    }
  }
}

export function stageTone(stage: Stage): StatusTone {
  switch (stage) {
    case "lead":
      return "info";
    case "onboarding":
      return "accent";
    case "documents":
      return "warning";
    case "preparation":
      return "progress";
    case "review":
      return "attention";
    case "approval":
      return "accent";
    case "filing":
      return "progress";
    case "delivery":
      return "success";
    case "renewal":
      return "neutral";
    case "canceled":
      return "destructive";
    default: {
      const exhaustive: never = stage;
      return exhaustive;
    }
  }
}

export function requestTone(state: RequestState): StatusTone {
  switch (state) {
    case "open":
    case "replacement":
    case "unavailable":
      return "warning";
    case "responded":
      return "attention";
    case "accepted":
      return "success";
    case "waived":
      return "neutral";
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

export function filingTone(status: FilingStatus): StatusTone {
  switch (status) {
    case "draft":
      return "info";
    case "changes":
      return "warning";
    case "signature":
      return "progress";
    case "transmitted":
      return "accent";
    case "accepted":
      return "success";
    case "rejected":
      return "destructive";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}
