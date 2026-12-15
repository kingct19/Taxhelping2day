import { BankPanel } from "@/components/portal/bank-panel";
import { SignaturesBoard } from "@/components/portal/signatures-board";
import { requireProfile } from "@/lib/auth";
import { clientIntake } from "@/lib/client-intake";
import { activeInvoicingProvider } from "@/lib/integrations/invoicing-provider";
import { packetDb, templatePreviewUrls } from "@/lib/docuseal";
import { signerLabel } from "@/lib/next-action";
import { packetFiles, packetSigners } from "@/lib/smartdoc-prefill";
import { accountFolder, efileRecordId, signedCopies, type SignedPacket } from "@/lib/signed-copies";
import type { SignatureKind } from "@/lib/types";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

type PacketRow = {
  id: string;
  return_id: string;
  status: string;
  files: unknown;
  template_id: number | null;
  template_ref: string | null;
  sign_url: string | null;
  signer_states: unknown;
};

type TemplateRow = {
  id: string;
  name: string;
  kind: string | null;
  docuseal_template_id: number | null;
};

export default async function SignaturesPage({ searchParams }: { searchParams: Promise<{ card?: string }> }) {
  const profile = await requireProfile("client");
  const { card } = await searchParams;
  const store = getStore();
  const mine = await store.listTeamReturns(profile.id);
  const [signatures, authorizations] = await Promise.all([
    store.listSignatures(profile.id),
    store.listAuthorizations(mine.map((item) => item.id)),
  ]);
  const db = packetDb();
  const [packetResult, templateResult, previews] = await Promise.all([
    db && mine.length ? db.from("signing_packets").select("id,return_id,status,files,template_id,template_ref,sign_url,signer_states").in("return_id", mine.map((item) => item.id)) : Promise.resolve(null),
    db ? db.from("signing_templates").select("id,name,kind,docuseal_template_id") : Promise.resolve(null),
    templatePreviewUrls(),
  ]);
  if (packetResult?.error) throw packetResult.error;
  if (templateResult?.error) throw templateResult.error;
  const templates = (templateResult?.data ?? []) as TemplateRow[];
  const envTemplate = Number(process.env.DOCUSEAL_ENGAGEMENT_TEMPLATE_ID);
  const packets = ((packetResult?.data ?? []) as PacketRow[]).map((packet): SignedPacket => {
    const listed = packet.template_ref ? templates.find((template) => template.id === packet.template_ref) : undefined;
    const byDocuseal = templates.find((template) => template.docuseal_template_id != null && template.docuseal_template_id === packet.template_id);
    const template = listed ?? byDocuseal;
    const templateKind = template?.kind || (envTemplate > 0 && packet.template_id === envTemplate ? "engagement" : null);
    const signer = packetSigners(packet.signer_states)[0];
    return {
      id: packet.id,
      returnId: packet.return_id,
      templateKind,
      templateName: template?.name ?? null,
      preview: template?.docuseal_template_id ? previews.get(template.docuseal_template_id) ?? null : null,
      status: packet.status,
      files: packetFiles(packet.files),
      signUrl: packet.sign_url,
      signer,
      signedAt: signer?.completedAt ?? null,
    };
  });
  const previewForKind = (kind: SignatureKind) => {
    const match = kind === "bank" ? "payment" : kind;
    const template = templates.find((item) => item.kind === match && item.docuseal_template_id);
    return template?.docuseal_template_id ? previews.get(template.docuseal_template_id) ?? null : null;
  };
  const mineIds = new Set(mine.map((item) => item.id));
  const efilePreview = templates.find((template) => template.docuseal_template_id && /8879|e-file|efile/i.test(template.name));
  const efileSrc = efilePreview?.docuseal_template_id ? previews.get(efilePreview.docuseal_template_id) ?? null : null;
  const labels = mine.map((item) => ({ id: item.id, label: `${item.taxYear} ${item.entity}`, year: item.taxYear, archived: Boolean(item.archivedAt) }));
  const documents = signedCopies({
    packets,
    signatures,
    returns: labels,
    previewForKind,
    authorizations: authorizations
      .filter((item) => (item.status === "signed" || item.status === "needed") && mineIds.has(item.returnId))
      .map((item) => ({ id: item.id, returnId: item.returnId, signer: signerLabel(item.signer), status: item.status, signedAt: item.signedAt, preview: efileSrc, recordId: efileRecordId(item.evidence), byEmail: item.signer === "spouse" })),
  });
  const returns = labels
    .filter((item) => !item.archived || documents.some((document) => document.returnId === item.id))
    .sort((left, right) => right.year - left.year || left.label.localeCompare(right.label))
    .map((item) => ({ id: item.id, label: item.label }))
    .concat(documents.some((document) => document.returnId === null) ? [{ id: accountFolder, label: "Account" }] : []);

  const paymentPacketOpen = packets.some((packet) => packet.templateKind === "payment" && packet.status !== "completed");
  const showBank = !signatures.some((item) => item.kind === "bank") && !paymentPacketOpen;
  const cardSetup = showBank && (await activeInvoicingProvider()) === "stripe";

  return (
    <div className="grid gap-4">
      {showBank ? <BankPanel signed={null} intake={clientIntake(profile)} cardSetup={cardSetup} cardUnavailable={card === "unavailable"} /> : null}
      <SignaturesBoard documents={documents} returns={returns} />
    </div>
  );
}
