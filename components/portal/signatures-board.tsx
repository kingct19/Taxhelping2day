import { EfilePanel } from "@/components/efile-panel";
import { LetterTrail, letterPhaseLabel } from "@/components/letter-trail";
import { LiniqoEmpty, liniqo } from "@/components/liniqo-empty";
import { BankPanel } from "@/components/portal/bank-panel";
import { PoaPanel } from "@/components/portal/poa-panel";
import type { PoaParty } from "@/lib/intake-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { signerLabel } from "@/lib/next-action";
import type { SignatureSections } from "@/lib/portal-signatures";
import { shortDate } from "@/lib/return-progress";
import type { EfileAuthorization, Profile, SignatureRecord } from "@/lib/types";

type BoardLetter = {
  status: "sent" | "opened" | "signed" | "declined";
  title: string;
  href: string | null;
  sentAt: string | null;
  openedAt: string | null;
  signedAt: string | null;
};

type OpenPacket = {
  id: string;
  title: string;
  detail: string;
};

type DoneFile = {
  id: string;
  index: number;
  title: string;
  name: string;
};

export function SignaturesBoard({
  sections,
  openLetter,
  finishedLetter,
  engagement,
  efile,
  readyPoa,
  profile,
  openPackets,
  signedAuthorizations,
  doneFiles,
  poa,
  bank = null,
  poaParties = [],
  showIntake = false,
}: {
  sections: SignatureSections;
  openLetter: BoardLetter | null;
  finishedLetter: BoardLetter | null;
  engagement: SignatureRecord | null;
  efile: { profileId: string; returnId: string; returnVersion: number; authorizations: EfileAuthorization[] } | null;
  readyPoa: boolean;
  profile: Profile;
  openPackets: OpenPacket[];
  signedAuthorizations: EfileAuthorization[];
  doneFiles: DoneFile[];
  poa: SignatureRecord | null;
  bank?: SignatureRecord | null;
  poaParties?: { party: PoaParty; signed: SignatureRecord | null; ready: boolean }[];
  showIntake?: boolean;
}) {
  return (
    <div className="grid gap-5">
      <header className="grid gap-1">
        <h1 className="font-serif text-3xl">Signatures</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          The engagement letter, the finished return, and Form 2848 stay separate. Signing here does not file a return or a power of attorney with the IRS.
        </p>
      </header>

      {sections.empty ? (
        <LiniqoEmpty id={liniqo.contract.id} title="Nothing to sign yet">
          Documents appear here when the firm prepares them.
        </LiniqoEmpty>
      ) : null}

      {sections.ready ? (
        <section className="grid gap-2">
          <h2 className="text-sm font-medium">Ready to sign</h2>
          {openLetter ? (
            <article className="grid gap-3 rounded-xl bg-card px-3 py-3 ring-1 ring-foreground/10">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium">{openLetter.title}</p>
                <Badge variant="progress">{letterPhaseLabel(openLetter.status)}</Badge>
              </div>
              <p className="text-sm text-muted-foreground">This starts the work. It does not authorize e-file.</p>
              <LetterTrail phase={openLetter.status} sentAt={openLetter.sentAt} openedAt={openLetter.openedAt} signedAt={openLetter.signedAt} />
              {openLetter.href ? (
                <Button nativeButton={false} className="w-fit" size="sm" render={<a href={openLetter.href} target="_blank" rel="noreferrer" />}>
                  Review and sign
                </Button>
              ) : (
                <p className="text-sm text-muted-foreground">Open the DocuSeal email to finish signing. The signed copy appears here afterward.</p>
              )}
            </article>
          ) : null}
          {efile ? (
            <EfilePanel mode="client" profileId={efile.profileId} returnId={efile.returnId} returnVersion={efile.returnVersion} authorizations={efile.authorizations} signerNames={{ taxpayer: profile.name, spouse: profile.spouseName }} />
          ) : null}
          {showIntake && !bank ? <BankPanel signed={null} /> : null}
          {showIntake
            ? poaParties.filter((item) => item.ready && !item.signed).map((item) => <PoaPanel key={item.party} profile={profile} party={item.party} signed={null} />)
            : readyPoa ? <PoaPanel profile={profile} signed={null} /> : null}
        </section>
      ) : null}

      {sections.preparing ? (
        <section className="grid gap-2">
          <h2 className="text-sm font-medium">Awaiting preparation</h2>
          {sections.awaitingLetter ? (
            <p className="rounded-xl bg-card px-3 py-3 text-sm text-muted-foreground ring-1 ring-foreground/10">The firm prepares your engagement letter. It will show here when they send it.</p>
          ) : null}
          {sections.awaitingEfile ? (
            <p className="rounded-xl bg-card px-3 py-3 text-sm text-muted-foreground ring-1 ring-foreground/10">The finished return shows here to sign once the firm uploads it.</p>
          ) : null}
          {sections.awaitingPoa ? (
            <p className="rounded-xl bg-card px-3 py-3 text-sm text-muted-foreground ring-1 ring-foreground/10">Form 2848 needs your name, address, taxpayer ID, and tax years before you can sign.</p>
          ) : null}
          {openPackets.map((packet) => (
            <article key={packet.id} className="rounded-xl bg-card px-3 py-3 text-sm ring-1 ring-foreground/10">
              <p className="font-medium">{packet.title}</p>
              <p className="text-muted-foreground">{packet.detail}</p>
            </article>
          ))}
        </section>
      ) : null}

      {sections.completed ? (
        <section className="grid gap-2">
          <h2 className="text-sm font-medium">Completed</h2>
          {finishedLetter ? (
            <article className="grid gap-3 rounded-xl bg-card px-3 py-3 ring-1 ring-foreground/10">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium">{finishedLetter.title}</p>
                <Badge variant={finishedLetter.status === "signed" ? "success" : "destructive"}>{letterPhaseLabel(finishedLetter.status)}</Badge>
              </div>
              <LetterTrail phase={finishedLetter.status} sentAt={finishedLetter.sentAt} openedAt={finishedLetter.openedAt} signedAt={finishedLetter.signedAt} />
              {engagement ? (
                <a className="text-sm underline" href={`/files/signatures/${engagement.id}`}>
                  Download signed engagement letter{engagement.signedAt ? ` · ${shortDate(engagement.signedAt)}` : ""}
                </a>
              ) : null}
            </article>
          ) : engagement ? (
            <a className="text-sm underline" href={`/files/signatures/${engagement.id}`}>
              Download signed engagement letter{engagement.signedAt ? ` · ${shortDate(engagement.signedAt)}` : ""}
            </a>
          ) : null}
          {signedAuthorizations.map((item) => (
            <p key={item.id} className="text-sm">
              Return signature · {signerLabel(item.signer)} · signed {item.signedAt ? shortDate(item.signedAt) : ""}
              {item.method === "manual" ? " · paper, recorded by the firm" : " · typed authorization for this version"}
            </p>
          ))}
          {doneFiles.map((file) => (
            <a key={`${file.id}-${file.index}`} className="text-sm underline" href={`/files/packets/${file.id}/${file.index}`}>
              Download {file.title} · {file.name}
            </a>
          ))}
          {(poaParties.length > 0 ? poaParties.flatMap((item) => (item.signed ? [item.signed] : [])) : poa ? [poa] : []).map((item) => (
            <a key={item.id} className="text-sm underline" href={`/files/signatures/${item.id}`}>
              Download signed Form 2848{item.signedAt ? ` · ${shortDate(item.signedAt)}` : ""}
            </a>
          ))}
          {bank ? (
            <a className="text-sm underline" href={`/files/signatures/${bank.id}`}>
              Download credit and bank authorization{bank.signedAt ? ` · ${shortDate(bank.signedAt)}` : ""}
            </a>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
