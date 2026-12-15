import { LockIcon } from "lucide-react";
import { lockedMessage, type AccessArea } from "@/lib/access";
import { cn } from "@/lib/utils";

export function LockedSection({ area, className }: { area: AccessArea; className?: string }) {
  return (
    <div role="note" data-locked={area} className={cn("flex items-center gap-2 rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground", className)}>
      <LockIcon className="size-4 shrink-0" aria-hidden />
      <p>{lockedMessage(area)}</p>
    </div>
  );
}
