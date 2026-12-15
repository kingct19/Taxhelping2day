import { EfilePanel } from "@/components/efile-panel";
import { ReturnPreview } from "@/components/return-preview";
import { returnVersionSigned } from "@/lib/client-home";
import { returnDeliveryMessage } from "@/lib/return-delivery";
import type { EfileAuthorization } from "@/lib/types";

export function FinishedReturn({
  filename,
  fileId,
  profileId,
  returnId,
  returnVersion,
  authorizations = [],
  signerNames,
}: {
  filename: string | null;
  fileId: string | null;
  profileId?: string;
  returnId?: string;
  returnVersion?: number;
  authorizations?: EfileAuthorization[];
  signerNames?: { taxpayer: string; spouse: string };
}) {
  const ready = Boolean(filename && fileId && profileId && returnId && returnVersion != null);
  const approved = ready && returnId && returnVersion != null && returnVersionSigned(authorizations, returnId, returnVersion);
  return (
    <section id="finished-return" className="grid gap-3 rounded-xl border border-primary/40 bg-primary/5 px-5 py-4">
      <div className="grid gap-1">
        <p className="text-xs font-semibold tracking-[0.14em] uppercase">{approved ? "Approved" : "Review and approve"}</p>
        {approved ? (
          <p className="max-w-xl text-sm text-muted-foreground">You approved this return. The firm can e-file this version.</p>
        ) : ready ? (
          <p className="max-w-xl text-sm text-muted-foreground">{returnDeliveryMessage}</p>
        ) : (
          <p className="max-w-xl text-sm text-muted-foreground">The finished return will show here when the firm sends it. Open it, then approve it so the firm can e-file.</p>
        )}
      </div>
      {ready && fileId ? <ReturnPreview name={filename ?? "Finished return"} src={`/files/documents/${fileId}?preview=1`} downloadHref={`/files/documents/${fileId}`} /> : null}
      {ready && profileId && returnId && returnVersion != null ? (
        <EfilePanel mode="client" embedded profileId={profileId} returnId={returnId} returnVersion={returnVersion} authorizations={authorizations} signerNames={signerNames} />
      ) : null}
    </section>
  );
}

export function FinalReturn({ filename, fileId }: { filename: string; fileId: string }) {
  return (
    <section id="finished-return" className="grid gap-3 rounded-xl border px-5 py-4">
      <div className="grid gap-1">
        <p className="text-xs font-semibold tracking-[0.14em] uppercase">Final return</p>
        <p className="max-w-xl text-sm text-muted-foreground">This is the return the firm filed. Download a copy for your records.</p>
      </div>
      <ReturnPreview name={filename} src={`/files/documents/${fileId}?preview=1`} downloadHref={`/files/documents/${fileId}`} />
    </section>
  );
}
