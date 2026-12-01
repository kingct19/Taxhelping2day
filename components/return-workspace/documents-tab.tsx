import { DocumentManager } from "@/components/return-workspace/document-manager";
import { Button } from "@/components/ui/button";
import { sendOrganizer } from "@/lib/actions";
import type { DocumentEntry } from "@/lib/return-documents";

export function DocumentsTab({
  profileId,
  returnId,
  entries,
  fileId,
  showOrganizer,
}: {
  profileId: string;
  returnId: string;
  entries: DocumentEntry[];
  fileId: string | null;
  showOrganizer: boolean;
}) {
  return (
    <div className="grid gap-4">
      {showOrganizer ? (
        <form action={sendOrganizer.bind(null, profileId, returnId)} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-3">
          <p className="text-sm text-muted-foreground">Some organizer items have not been sent to the client.</p>
          <Button type="submit" variant="outline" size="sm">Send organizer</Button>
        </form>
      ) : null}
      <DocumentManager profileId={profileId} returnId={returnId} entries={entries} fileId={fileId} />
    </div>
  );
}
