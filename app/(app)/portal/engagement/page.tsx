import { LetterTrail } from "@/components/letter-trail";
import { packetDb, refreshProfileLetters } from "@/lib/docuseal";
import { requireProfile } from "@/lib/auth";
import { engagementLetter, engagementLetterTitle } from "@/lib/engagement-letter";
import { taxpayerTypeLabel } from "@/lib/types";
import { packetFiles } from "@/lib/smartdoc-prefill";
import { getStore } from "@/lib/store";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { signingStatusLabel } from "@/lib/signing-status";

export const dynamic = "force-dynamic";

type ClientPacket = {
  id: string;
  return_id: string;
  status: string;
  files: unknown;
  template_ref: string | null;
};

export default async function EngagementPage() {
  const profile = await requireProfile("client");
  await refreshProfileLetters(profile.id);
  const signatures = await getStore().listSignatures(profile.id);
  const returns = await getStore().listReturns(profile.id);
  const db = packetDb();
  const packets = db && returns.length
    ? await db.from("signing_packets").select("id,return_id,status,files,template_ref").in("return_id", returns.map((item) => item.id))
    : null;
  if (packets?.error) throw packets.error;
  const names = new Map<string, { name: string; kind: string | null }>();
  if (db) {
    const templates = await db.from("signing_templates").select("id,name,kind");
    if (templates.error) throw templates.error;
    for (const template of templates.data ?? []) names.set(template.id, { name: template.name, kind: template.kind });
  }
  const signed = signatures.find((item) => item.kind === "engagement");
  const rows = (packets?.data ?? []) as ClientPacket[];
  const letter = await engagementLetter(returns.map((item) => item.id));

  return (
    <>
      <a className="text-sm underline" href="/portal/signatures">Documents</a>
      <h1 className="font-serif text-3xl">{letter.status === "unsigned" ? "Engagement letter" : letter.title}</h1>
      <Alert>
        <AlertTitle>Documents for signature</AlertTitle>
        <AlertDescription>
          Your preparer emails each document that needs a signature. A signed copy appears here after it is complete.
        </AlertDescription>
      </Alert>
      {rows.map((packet) => {
        const item = returns.find((row) => row.id === packet.return_id);
        const files = packetFiles(packet.files);
        const template = packet.template_ref ? names.get(packet.template_ref) : undefined;
        const title = item && template?.kind === "engagement"
          ? engagementLetterTitle({ name: profile.name, year: item.taxYear, type: taxpayerTypeLabel(item.taxpayerType).toLowerCase(), entity: item.entity })
          : template?.name || "Engagement letter";
        return (
          <section key={packet.id} className="grid gap-1">
            <h2 className="font-medium">{title}</h2>
            <p className="text-sm text-muted-foreground">{item?.entity} · {item?.taxYear} · {signingStatusLabel(packet.status)}</p>
            {files.map((file, index) => (
              <a key={`${packet.id}-${index}`} className="underline" href={`/files/packets/${packet.id}/${index}`}>{file.name}</a>
            ))}
          </section>
        );
      })}
      {letter.status === "sent" || letter.status === "opened" || letter.status === "signed" || letter.status === "declined" ? (
        <LetterTrail phase={letter.status} sentAt={letter.sentAt} openedAt={letter.openedAt} signedAt={letter.signedAt} />
      ) : null}
      {letter.status !== "unsigned" && letter.href ? (
        <Button nativeButton={false} className="w-fit" render={<a href={letter.href} target="_blank" rel="noreferrer" />}>
          Review and sign
        </Button>
      ) : null}
      {letter.status === "declined" ? (
        <Button nativeButton={false} className="w-fit" render={<a href="/portal/messages" />}>
          Message the firm
        </Button>
      ) : null}
      {signed ? (
        <a className="underline" href={`/files/signatures/${signed.id}`}>
          Download signed letter
        </a>
      ) : null}
      {letter.status === "unsigned" && rows.length === 0 && !signed ? <p>The firm prepares your engagement letter in Smartdocs. It will be ready here when they send it.</p> : null}
    </>
  );
}
