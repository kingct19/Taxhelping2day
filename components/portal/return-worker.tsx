import Link from "next/link";
import { MessageSquareIcon, PhoneIcon } from "lucide-react";
import { PortalAvatar } from "@/components/portal/portal-avatar";
import { Button } from "@/components/ui/button";

export type ReturnWorker = {
  id: string;
  name: string;
  email: string;
  avatarPath: string | null;
  imageUrl?: string | null;
  phoneHref: string;
  assigned: boolean;
};

export function ReturnWorkerCard({ worker, returnId }: { worker: ReturnWorker; returnId: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card px-3 py-3 ring-1 ring-foreground/10">
      <div className="flex min-w-0 items-center gap-3">
        <PortalAvatar id={worker.id} name={worker.name} email={worker.email} avatarPath={worker.avatarPath} imageUrl={worker.imageUrl} className="size-10 text-sm" />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{worker.name}</p>
          <p className="truncate text-xs text-muted-foreground">{worker.assigned ? "Working on this return" : "Your tax professional"}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button nativeButton={false} variant="outline" size="sm" render={<Link href={`/portal/messages?return=${returnId}`} />}>
          <MessageSquareIcon data-icon="inline-start" />
          Message
        </Button>
        <Button nativeButton={false} variant="outline" size="sm" render={<a href={worker.phoneHref} />}>
          <PhoneIcon data-icon="inline-start" />
          Call
        </Button>
      </div>
    </div>
  );
}
