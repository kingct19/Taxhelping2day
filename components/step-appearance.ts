import type { StepMark } from "@/lib/status-tone";

const doneMark = "border-emerald-600/20 bg-emerald-500/15 text-emerald-900 shadow-none group-hover:border-emerald-600/30 group-data-[state=active]:border-emerald-600/20 group-data-[state=active]:bg-emerald-500/15 group-data-[state=active]:text-emerald-900 group-data-[state=active]:shadow-none group-data-[state=completed]:border-emerald-600/20 group-data-[state=completed]:bg-emerald-500/15 group-data-[state=completed]:text-emerald-900 group-data-[position=previous]:text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-400/25 dark:text-emerald-200 dark:group-data-[state=active]:border-emerald-400/30 dark:group-data-[state=active]:bg-emerald-400/25 dark:group-data-[state=active]:text-emerald-200 dark:group-data-[state=completed]:border-emerald-400/30 dark:group-data-[state=completed]:bg-emerald-400/25 dark:group-data-[state=completed]:text-emerald-200 dark:group-data-[position=previous]:text-emerald-200";
const blockedMark = "border-rose-700/20 bg-rose-600/20 text-rose-900 shadow-none group-hover:border-rose-700/30 group-data-[state=error]:border-rose-700/20 group-data-[state=error]:bg-rose-600/20 group-data-[state=error]:text-rose-900 dark:border-rose-300/25 dark:bg-rose-400/30 dark:text-rose-100 dark:group-data-[state=error]:border-rose-300/25 dark:group-data-[state=error]:bg-rose-400/30 dark:group-data-[state=error]:text-rose-100";
const needsYouMark = "border-orange-600/25 bg-orange-500/30 text-orange-950 shadow-none group-hover:border-orange-600/40 group-data-[state=active]:border-orange-600/30 group-data-[state=active]:bg-orange-500/30 group-data-[state=active]:text-orange-950 group-data-[state=active]:shadow-none dark:border-orange-300/30 dark:bg-orange-400/30 dark:text-orange-100 dark:group-data-[state=active]:border-orange-300/30 dark:group-data-[state=active]:bg-orange-400/30 dark:group-data-[state=active]:text-orange-100";
const progressMark = "border-amber-500/40 bg-amber-300/70 text-amber-950 shadow-none group-hover:border-amber-500/50 group-data-[state=active]:border-amber-500/40 group-data-[state=active]:bg-amber-300/70 group-data-[state=active]:text-amber-950 group-data-[state=active]:shadow-none dark:border-amber-300/40 dark:bg-amber-400/35 dark:text-amber-100 dark:group-data-[state=active]:border-amber-300/40 dark:group-data-[state=active]:bg-amber-400/35 dark:group-data-[state=active]:text-amber-100";
const waitingMark = "border-sky-400 bg-sky-200 text-sky-950 shadow-none group-hover:border-sky-500 group-data-[state=active]:border-sky-400 group-data-[state=active]:bg-sky-200 group-data-[state=active]:text-sky-950 group-data-[state=active]:shadow-none dark:border-sky-400 dark:bg-sky-400/30 dark:text-sky-100 dark:group-data-[state=active]:border-sky-400 dark:group-data-[state=active]:bg-sky-400/30 dark:group-data-[state=active]:text-sky-100";

export function stepIndicatorClass(mark: StepMark): string | undefined {
  switch (mark) {
    case "done":
      return doneMark;
    case "blocked":
      return blockedMark;
    case "needs_you":
      return needsYouMark;
    case "progress":
      return progressMark;
    case "waiting":
      return waitingMark;
    case "plain":
      return undefined;
    default: {
      const exhaustive: never = mark;
      return exhaustive;
    }
  }
}

export function stepTextClass(mark: StepMark): string | undefined {
  switch (mark) {
    case "blocked":
      return "text-rose-900 hover:text-rose-950 data-[state=error]:text-rose-900 hover:data-[state=error]:text-rose-950 dark:text-rose-200 dark:hover:text-rose-100 dark:data-[state=error]:text-rose-200 dark:hover:data-[state=error]:text-rose-100";
    case "needs_you":
      return "text-orange-950 hover:text-orange-950 dark:text-orange-200 dark:hover:text-orange-100";
    case "progress":
      return "text-amber-950 hover:text-amber-950 dark:text-amber-200 dark:hover:text-amber-100";
    case "waiting":
      return "text-sky-900 hover:text-sky-900 dark:text-sky-200 dark:hover:text-sky-200";
    case "done":
    case "plain":
      return undefined;
    default: {
      const exhaustive: never = mark;
      return exhaustive;
    }
  }
}

export function stepDescriptionClass(mark: StepMark): string | undefined {
  switch (mark) {
    case "blocked":
      return "text-rose-800/80 dark:text-rose-200/80";
    case "needs_you":
      return "text-orange-800 dark:text-orange-200";
    case "progress":
      return "text-amber-800 dark:text-amber-200";
    case "waiting":
      return "text-sky-800 dark:text-sky-200";
    case "done":
    case "plain":
      return undefined;
    default: {
      const exhaustive: never = mark;
      return exhaustive;
    }
  }
}
