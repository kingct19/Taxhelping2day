import type { ReactNode } from "react";
import { EngagementPacket } from "@/components/engagement-packet";
import { signingPhase } from "@/components/letter-trail";
import { SmartdocThumb } from "@/components/smartdocs/smartdoc-thumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { packetDb, templatePreviewUrls } from "@/lib/docuseal";
import type { LetterPhase } from "@/lib/engagement";
import { returnDataFormReady } from "@/lib/data-wizard";
import { poaKind, poaPartyLabel, requiredPoaParties, signedKind } from "@/lib/intake-forms";
import type { ReturnDesk } from "@/lib/return-desk";
import { packetFiles, packetSigners } from "@/lib/smartdoc-prefill";
import { engagementHasTaxReturn } from "@/lib/return-workflow";
import type { Profile, ServiceLine, SignatureRecord, TaxpayerType } from "@/lib/types";

type TemplatePreview = { id: string; name: string; kind: string | null; docuseal_template_id: number | null; archived_at: string | null };
type PacketRow = { id: string; template_id: number | null; template_ref: string | null; status: string; signer_states?: unknown; files?: unknown };

function includesName(template: TemplatePreview, words: string[]): boolean {
  const name = template.name.toLowerCase();
  return words.some((word) => name.includes(word));
}

function previewSrc(templates: TemplatePreview[], previews: Map<number, string>, match: (template: TemplatePreview) => boolean): string | null {
  const template = templates.find((item) => !item.archived_at && item.docuseal_template_id && match(item));
  if (!template?.docuseal_template_id) return null;
  return previews.get(template.docuseal_template_id) ?? null;
}

function letterLabel(letter: LetterPhase | undefined): string {
  switch (letter) {
    case "signed":
      return "Signed";
    case "opened":
      return "Opened";
    case "sent":
      return "Sent";
    case "declined":
      return "Declined";
    case "unsigned":
    case undefined:
      return "Not started";
    default: {
      const exhaustive: never = letter;
      return exhaustive;
    }
  }
}

function letterTone(letter: LetterPhase | undefined): "success" | "destructive" | "progress" | "neutral" {
  switch (letter) {
    case "signed":
      return "success";
    case "declined":
      return "destructive";
    case "sent":
    case "opened":
      return "progress";
    case "unsigned":
    case undefined:
      return "neutral";
    default: {
      const exhaustive: never = letter;
      return exhaustive;
    }
  }
}

function FormRow({ title, detail, status, tone, src, download, children }: { title: string; detail: string; status: string; tone: "success" | "destructive" | "progress" | "warning" | "neutral"; src: string | null; download?: string | null; children?: ReactNode }) {
  return (
    <li className="grid gap-3 px-3 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <SmartdocThumb src={src} name={title} />
          <div className="min-w-0">
            <p className="text-sm font-medium">{title}</p>
            <p className="mt-0.5 text-sm text-muted-foreground">{detail}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {download ? <Button nativeButton={false} variant="outline" size="sm" render={<a href={download} />}>Download</Button> : null}
          <Badge variant={tone}>{status}</Badge>
        </div>
      </div>
      {children}
    </li>
  );
}

function letterFile(packets: PacketRow[], templates: TemplatePreview[], letterId: number, signatures: SignatureRecord[]): string | null {
  for (const packet of packets) {
    const template = templates.find((item) => item.id === packet.template_ref);
    const engagement = template?.kind === "engagement" || (!packet.template_ref && packet.template_id === letterId);
    if (!engagement) continue;
    const signer = packetSigners(packet.signer_states)[0];
    if (signingPhase(packet.status, signer) !== "signed") continue;
    if (packetFiles(packet.files).length === 0) continue;
    return `/files/packets/${packet.id}/0`;
  }
  const signed = signatures.find((item) => item.kind === "engagement");
  return signed ? `/files/signatures/${signed.id}` : null;
}

export async function FormsTab({
  profileId,
  returnId,
  email,
  profile,
  letter,
  signatures,
  desk,
  taxpayerType,
  services,
}: {
  profileId: string;
  returnId: string;
  email: string;
  profile: Profile;
  letter: LetterPhase | undefined;
  signatures: SignatureRecord[];
  desk: ReturnDesk;
  taxpayerType: TaxpayerType;
  services: readonly ServiceLine[];
}) {
  const poa = signatures.find((item) => item.kind === "poa") ?? null;
  const bank = signedKind(signatures, "bank");
  const ready = engagementHasTaxReturn(services) ? returnDataFormReady(profile, desk, taxpayerType) : Boolean(desk.serviceSavedAt);
  const db = packetDb();
  const [previews, templatesResult, packetsResult] = await Promise.all([
    templatePreviewUrls(),
    db ? db.from("signing_templates").select("id,name,kind,docuseal_template_id,archived_at") : Promise.resolve(null),
    db ? db.from("signing_packets").select("id,template_id,template_ref,status,signer_states,files").eq("return_id", returnId) : Promise.resolve(null),
  ]);
  if (templatesResult?.error) throw templatesResult.error;
  if (packetsResult?.error) throw packetsResult.error;
  const templates = (templatesResult?.data ?? []) as TemplatePreview[];
  const packets = (packetsResult?.data ?? []) as PacketRow[];
  const letterId = Number(process.env.DOCUSEAL_ENGAGEMENT_TEMPLATE_ID);
  const letterPreview = previewSrc(templates, previews, (template) => template.kind === "engagement" || template.docuseal_template_id === letterId);
  const dataPreview = previewSrc(templates, previews, (template) => template.kind !== "engagement" && includesName(template, ["data form", "intake"]));
  const paymentTemplate = templates.find((template) => template.kind === "payment" && !template.archived_at);
  const paymentPacket = packets.find((packet) => packet.template_ref === paymentTemplate?.id);
  const paymentPhase = paymentPacket ? signingPhase(paymentPacket.status, packetSigners(paymentPacket.signer_states)[0]) : null;
  const paymentSigned = Boolean(bank) || paymentPhase === "signed";
  const bankPreview = previewSrc(templates, previews, (template) => template.kind === "payment" || (template.kind !== "engagement" && includesName(template, ["bank", "credit"])));
  const poaPreview = previewSrc(templates, previews, (template) => template.kind !== "engagement" && includesName(template, ["2848", "power of attorney", "poa"]));
  const letterDownload = letter === "signed" || signatures.some((item) => item.kind === "engagement") ? letterFile(packets, templates, letterId, signatures) : null;

  return (
    <section className="rounded-lg border">
      <div className="border-b px-3 py-3">
        <h2 className="text-sm font-medium">Intake forms</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">The client completes these in the portal before documents.</p>
      </div>
      <ul className="grid divide-y">
        <FormRow
          title="Data form"
          detail={ready ? "Saved for this return." : "The client finishes this in the portal for this return."}
          status={ready ? "Done" : "Needs you"}
          tone={ready ? "success" : "warning"}
          src={dataPreview}
        />
        <FormRow
          title="Payment authorization"
          detail="DocuSeal emails this when the return opens. The client and the firm both sign it."
          status={paymentSigned ? "Signed" : paymentPhase ? letterLabel(paymentPhase) : "Not started"}
          tone={paymentSigned ? "success" : paymentPhase === "declined" ? "destructive" : paymentPhase ? "progress" : "neutral"}
          src={bankPreview}
          download={bank ? `/files/signatures/${bank.id}` : paymentPhase === "signed" && paymentPacket && packetFiles(paymentPacket.files).length > 0 ? `/files/packets/${paymentPacket.id}/0` : null}
        />
        <FormRow title="Engagement letter" detail="The agreement for this return." status={letterLabel(letter)} tone={letterTone(letter)} src={letterPreview} download={letterDownload}>
          <EngagementPacket profileId={profileId} returnId={returnId} email={email} embedded />
        </FormRow>
        {requiredPoaParties(profile, services).map((party) => {
          const signed = party === "taxpayer" ? poa : signedKind(signatures, poaKind(party));
          return (
            <FormRow
              key={party}
              title={poaPartyLabel(party)}
              detail="Form 2848. The firm submits it to the IRS."
              src={poaPreview}
              status={signed ? "Signed" : "Not started"}
              tone={signed ? "success" : "neutral"}
              download={signed ? `/files/signatures/${signed.id}` : null}
            />
          );
        })}
      </ul>
    </section>
  );
}
