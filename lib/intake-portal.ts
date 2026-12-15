import { signingPhase } from "@/components/letter-trail";
import type { Household } from "@/lib/client-intake";
import { bothPartyDocuments, documentApplies } from "@/lib/practice-smartdocs";
import type { PacketSigner } from "@/lib/smartdoc-prefill";

export type IntakeFormPhase = "needed" | "sent" | "opened" | "signed" | "declined";

export type IntakeFormRow = {
  id: string;
  title: string;
  detail: string;
  phase: IntakeFormPhase;
  href: string | null;
  external: boolean;
  preview: string | null;
  sentAt: string | null;
  openedAt: string | null;
  signedAt: string | null;
};

export type IntakePacket = {
  id: string;
  templateKind: string | null;
  status: string;
  signUrl: string | null;
  sentAt: string | null;
  preview: string | null;
  signer: PacketSigner | undefined;
};

function signHref(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    if (url.hostname !== "docuseal.com" && !url.hostname.endsWith(".docuseal.com")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function latest(kind: string, packets: IntakePacket[]): IntakePacket | null {
  const matches = packets.filter((packet) => packet.templateKind === kind);
  const open = matches.filter((packet) => signingPhase(packet.status, packet.signer) !== "signed");
  return open.at(-1) ?? matches.at(-1) ?? null;
}

function blank(row: Omit<IntakeFormRow, "preview">, preview: string | null): IntakeFormRow {
  return { ...row, preview };
}

export function intakeFormRows(input: {
  dataReady: boolean;
  dataHref: string;
  taxpayerType: string;
  spouseName: string;
  intake?: Household["intake"];
  packets: IntakePacket[];
  previewForKind?: (kind: string) => string | null;
  serviceOnly?: boolean;
}): IntakeFormRow[] {
  const client = { taxpayerType: input.taxpayerType, spouseName: input.spouseName, intake: input.intake };
  const previewFor = input.previewForKind ?? (() => null);
  const data: IntakeFormRow = {
    id: "data",
    title: input.serviceOnly ? "Services" : "Data form",
    detail: input.dataReady
      ? input.serviceOnly ? "Saved for this engagement. Open it if something changed." : "Saved for this return. Open it if something changed."
      : input.serviceOnly ? "Choose the services for this engagement." : "Review the answers for this return. Anything already on file is filled in.",
    phase: input.dataReady ? "signed" : "needed",
    href: input.dataHref,
    external: false,
    sentAt: null,
    openedAt: null,
    signedAt: null,
    preview: previewFor("data"),
  };
  const applicable = bothPartyDocuments.filter((document) => documentApplies(document.kind, client));
  const documents = input.serviceOnly ? applicable.filter((document) => document.kind === "engagement" || document.kind === "engagement_business") : applicable;
  const forms = documents.map((document) => {
    const packet = latest(document.kind, input.packets);
    const preview = packet?.preview ?? previewFor(document.kind);
    if (!packet) {
      return blank({
        id: document.kind,
        title: document.name,
        detail: input.dataReady
          ? "The firm is preparing this form. You'll get an email when it's ready to sign."
          : "Finish the data form first. The firm sends this form after that, and you'll get an email when it's ready to sign.",
        phase: "needed" as const,
        href: null,
        external: false,
        sentAt: null,
        openedAt: null,
        signedAt: null,
      }, preview);
    }
    const phase = signingPhase(packet.status, packet.signer);
    const sentAt = packet.signer?.sentAt || packet.sentAt;
    const openedAt = packet.signer?.openedAt ?? null;
    const signedAt = packet.signer?.completedAt ?? null;
    const href = phase === "declined" ? "/portal/messages" : phase === "signed" ? null : signHref(packet.signUrl);
    const detail = phase === "declined" ? "You declined this form. Message the firm to talk it through or get another copy." : phase === "signed" ? "Signed for this return." : "Review it, then sign.";
    return blank({
      id: packet.id,
      title: document.name,
      detail,
      phase,
      href,
      external: Boolean(href) && phase !== "declined",
      sentAt,
      openedAt,
      signedAt,
    }, preview);
  });
  return [data, ...forms];
}
