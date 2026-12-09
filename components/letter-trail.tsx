import type { LetterPhase } from "@/lib/engagement";
import { shortDateTime } from "@/lib/return-progress";
import type { PacketSigner } from "@/lib/smartdoc-prefill";
import { Badge } from "@/components/ui/badge";

export function signingPhase(status: string, signer: PacketSigner | undefined): Exclude<LetterPhase, "unsigned"> {
  if (status === "completed" || signer?.status === "completed" || signer?.completedAt) return "signed";
  if (status === "declined" || signer?.status === "declined") return "declined";
  if (signer?.status === "opened" || signer?.openedAt) return "opened";
  return "sent";
}

function phaseLabel(phase: Exclude<LetterPhase, "unsigned">): string {
  switch (phase) {
    case "sent":
      return "Sent";
    case "opened":
      return "Opened";
    case "signed":
      return "Signed";
    case "declined":
      return "Declined";
    default: {
      const exhaustive: never = phase;
      return exhaustive;
    }
  }
}

export function letterPhaseLabel(phase: Exclude<LetterPhase, "unsigned">): string {
  return phaseLabel(phase);
}

export type LetterLogLine = { label: "Sent" | "Opened"; at: string };

export function letterActivity(input: {
  phase: Exclude<LetterPhase, "unsigned">;
  sentAt: string | null;
  openedAt: string | null;
  signedAt: string | null;
}): { label: string; tone: "progress" | "success" | "destructive"; at: string | null; lines: LetterLogLine[] } {
  const lines: LetterLogLine[] = [];
  if (input.phase !== "sent" && input.sentAt) lines.push({ label: "Sent", at: input.sentAt });
  if ((input.phase === "signed" || input.phase === "declined") && input.openedAt) lines.push({ label: "Opened", at: input.openedAt });
  const at = input.phase === "signed" ? input.signedAt : input.phase === "opened" ? input.openedAt : input.phase === "sent" ? input.sentAt : null;
  const tone = input.phase === "signed" ? "success" : input.phase === "declined" ? "destructive" : "progress";
  return { label: phaseLabel(input.phase), tone, at, lines };
}

export function LetterTrail({
  phase,
  sentAt,
  openedAt,
  signedAt,
  detail,
}: {
  phase: Exclude<LetterPhase, "unsigned">;
  sentAt: string | null;
  openedAt: string | null;
  signedAt: string | null;
  detail?: string | null;
}) {
  const activity = letterActivity({ phase, sentAt, openedAt, signedAt });
  const when = activity.at ? shortDateTime(activity.at) : null;
  const beside = [detail, when].filter(Boolean).join(" · ");

  return (
    <div className="grid gap-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Badge variant={activity.tone}>{activity.label}</Badge>
        {beside ? <span className="text-sm text-muted-foreground">{beside}</span> : null}
      </div>
      {activity.lines.length > 0 ? (
        <ul className="grid gap-0.5 text-xs text-muted-foreground">
          {activity.lines.map((line) => (
            <li key={line.label}>{line.label} · {shortDateTime(line.at)}</li>
          ))}
        </ul>
      ) : null}
      {phase === "declined" ? <p className="text-xs text-destructive">The client declined this copy.</p> : null}
    </div>
  );
}
