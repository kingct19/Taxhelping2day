import { recordManualEfile, requestSignatures, reviseReturn, sendSpouseEfileLink } from "@/lib/actions";
import { signerLabel } from "@/lib/next-action";
import { ReturnSignForm } from "@/components/portal/return-sign-form";
import type { EfileAuthorization } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function authorizationCopy(mode: "staff" | "client") {
  switch (mode) {
    case "staff":
      return "This lets the firm e-file this version. It is separate from the engagement letter. If the numbers change, ask again.";
    case "client":
      return "Review the finished return, then sign here so the firm can e-file this version. Draw your signature, or type your name. This is separate from the engagement letter.";
    default: {
      const exhaustive: never = mode;
      return exhaustive;
    }
  }
}

function SpouseNote({ name }: { name: string }) {
  return (
    <p className="text-sm text-muted-foreground">
      {name.trim() || "Your spouse"} signs separately, from the link we email to them. Check that their email is on your data form.
    </p>
  );
}

export function EfilePanel({
  profileId,
  returnId,
  returnVersion,
  authorizations,
  mode,
  embedded = false,
  signerNames,
}: {
  profileId: string;
  returnId: string;
  returnVersion: number;
  authorizations: EfileAuthorization[];
  mode: "staff" | "client";
  embedded?: boolean;
  signerNames?: { taxpayer: string; spouse: string };
}) {
  const rows = authorizations.filter((item) => item.returnId === returnId && item.returnVersion === returnVersion);
  if (embedded) {
    return (
      <div className="grid gap-3">
        {mode === "client" && rows.filter((row) => row.status === "needed").map((row) => row.signer === "taxpayer" ? (
          <ReturnSignForm
            key={row.signer}
            returnId={returnId}
            signer={row.signer}
            returnVersion={returnVersion}
            defaultName={signerNames?.taxpayer ?? ""}
          />
        ) : (
          <SpouseNote key={row.signer} name={signerNames?.spouse ?? ""} />
        ))}
        {rows.some((row) => row.status === "signed") && !rows.some((row) => row.status === "needed") ? (
          <p className="text-sm text-muted-foreground">Approved. The firm can e-file this version.</p>
        ) : null}
      </div>
    );
  }
  return (
    <section className="grid gap-3 rounded-md border p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium">{mode === "staff" ? "Form 8879" : "Sign the return"}</h2>
        <Badge variant="neutral">Version {returnVersion}</Badge>
      </div>
      <p className="text-sm text-muted-foreground">
        {authorizationCopy(mode)}
      </p>
      {rows.length === 0 && <p className="text-sm text-muted-foreground">No authorization has been requested for this version.</p>}
      <ul className="grid">
        {rows.map((row) => (
          <li key={row.id} className="flex items-center justify-between gap-3 border-t py-2 first:border-t-0 first:pt-0">
            <span className="text-sm">
              {signerLabel(row.signer)}
              {row.method === "manual" ? <span className="text-muted-foreground"> · paper</span> : null}
            </span>
            <Badge variant={row.status === "signed" ? "success" : "progress"}>
              {row.status === "signed" ? `Signed ${row.signedAt?.slice(0, 10) ?? ""}` : "Needed"}
            </Badge>
          </li>
        ))}
      </ul>
      {mode === "staff" && (
        <div className="flex flex-wrap gap-2">
          <form action={requestSignatures.bind(null, profileId, returnId)}><Button type="submit" size="sm">Ask for Form 8879</Button></form>
          <form action={reviseReturn.bind(null, profileId, returnId)}><Button type="submit" size="sm" variant="outline">Numbers changed</Button></form>
        </div>
      )}
      {mode === "staff" && rows.filter((row) => row.status === "needed").map((row) => (
        <form key={row.signer} action={recordManualEfile.bind(null, profileId, returnId)} className="grid gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">{signerLabel(row.signer)} paper signature</span>
          <div className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="signer" value={row.signer} />
            <Input name="note" required maxLength={1000} aria-label={`How the ${signerLabel(row.signer).toLowerCase()} signed on paper`} placeholder={`${signerLabel(row.signer)} signed on paper`} className="min-w-40 flex-1" />
            <Button type="submit" size="sm" variant="outline">Record</Button>
          </div>
        </form>
      ))}
      {mode === "staff" && rows.some((row) => row.signer === "spouse" && row.status === "needed") && (
        <form action={sendSpouseEfileLink.bind(null, profileId, returnId)}>
          <Button type="submit" size="sm" variant="outline">Email the spouse a signing link</Button>
        </form>
      )}
      {mode === "client" && rows.filter((row) => row.status === "needed").map((row) => row.signer === "taxpayer" ? (
        <ReturnSignForm
          key={row.signer}
          returnId={returnId}
          signer={row.signer}
          returnVersion={returnVersion}
          defaultName={signerNames?.taxpayer ?? ""}
        />
      ) : (
        <SpouseNote key={row.signer} name={signerNames?.spouse ?? ""} />
      ))}
    </section>
  );
}
