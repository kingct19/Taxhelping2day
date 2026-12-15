import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { signDocumentForm } from "@/lib/actions";
import { firm } from "@/lib/firm";
import { poaKind, poaPartyLabel, type PoaParty } from "@/lib/intake-forms";
import type { Profile, SignatureRecord } from "@/lib/types";
import { SignaturePad } from "@/components/signature-pad";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export function PoaPanel({
  profile,
  signed,
  party = "taxpayer",
  readOnly = false,
}: {
  profile: Profile;
  signed: SignatureRecord | null;
  party?: PoaParty;
  readOnly?: boolean;
}) {
  const ready = Boolean(profile.name && profile.address && profile.taxIdLast4 && profile.taxYears?.trim() && (party !== "spouse" || profile.spouseName.trim()));
  const who = party === "spouse" ? profile.spouseName || "Spouse" : party === "business" ? "The LLC" : profile.name || "Taxpayer";
  return (
    <section id={party === "taxpayer" ? "poa" : `poa-${party}`} className="grid gap-3 rounded-lg border border-border bg-card px-3 py-3">
      <Alert>
        <AlertTitle>{poaPartyLabel(party)}</AlertTitle>
        <AlertDescription>
          {who} is the taxpayer on this Form 2848. {firm.representative} is the representative. A drawn or typed signature is accepted by the IRS only when the firm uploads the PDF at IRS.gov/Submit2848. This portal does not send the form to the IRS.
        </AlertDescription>
      </Alert>
      {signed ? (
        <a className="text-sm underline" href={`/files/signatures/${signed.id}`}>
          Download signed Form 2848
        </a>
      ) : (
        <ActionForm action={signDocumentForm} className="flex flex-col gap-4">
          <input type="hidden" name="kind" value={poaKind(party)} />
          {party === "spouse" ? (
            <label className="grid gap-1 text-sm">
              Spouse Social Security number
              <Input name="spouseTaxId" inputMode="numeric" autoComplete="off" required minLength={9} maxLength={11} />
            </label>
          ) : null}
          <p className="text-sm">
            Tax years covered: {profile.taxYears || "Enter your tax years in your profile"}.{" "}
            <Link href="/portal/profile" className="underline">Edit profile</Link>
          </p>
          <SignaturePad allowType defaultName={party === "spouse" ? profile.spouseName : profile.name} />
          <SubmitButton disabled={readOnly || !ready} pendingLabel="Signing…">
            Sign Form 2848
          </SubmitButton>
          {!ready ? <p className="text-sm text-muted-foreground">Save the name, address, taxpayer ID, and tax years before signing.</p> : null}
        </ActionForm>
      )}
    </section>
  );
}
