import { signingPhase } from "@/components/letter-trail";
import { shortDate } from "@/lib/return-progress";
import type { PacketSigner } from "@/lib/smartdoc-prefill";
import type { SignatureKind, SignatureRecord } from "@/lib/types";

export type DocumentPhase = "needed" | "sent" | "opened" | "signed" | "declined";
export type DocumentAction = "download" | "sign";

export type SignedCopy = {
  id: string;
  returnId: string | null;
  title: string;
  detail: string;
  href: string | null;
  external: boolean;
  action: DocumentAction | null;
  phase: DocumentPhase;
  preview: string | null;
  signedAt: string | null;
};

export type SignedPacket = {
  id: string;
  returnId: string;
  templateKind: string | null;
  templateName: string | null;
  preview: string | null;
  status: string;
  files: { name: string }[];
  signUrl: string | null;
  signer: PacketSigner | undefined;
  signedAt: string | null;
};

const signatureTitles: Record<SignatureKind, string> = {
  engagement: "Engagement letter",
  poa: "Form 2848, taxpayer",
  poa_spouse: "Form 2848, spouse",
  poa_business: "Form 2848, business",
  bank: "Payment authorization",
};

function coveredKind(templateKind: string | null): SignatureKind | null {
  switch (templateKind) {
    case "engagement":
      return "engagement";
    case "payment":
      return "bank";
    case "poa":
      return "poa";
    case "poa_spouse":
      return "poa_spouse";
    case "poa_business":
      return "poa_business";
    default:
      return null;
  }
}

function isAudit(name: string): boolean {
  return /audit log/i.test(name);
}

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

function phaseRank(phase: DocumentPhase): number {
  switch (phase) {
    case "needed":
      return 0;
    case "opened":
      return 1;
    case "sent":
      return 2;
    case "declined":
      return 3;
    case "signed":
      return 4;
    default: {
      const exhaustive: never = phase;
      return exhaustive;
    }
  }
}

export function signedCopies(input: {
  packets: SignedPacket[];
  signatures: SignatureRecord[];
  returns: { id: string; label: string }[];
  previewForKind: (kind: SignatureKind) => string | null;
  authorizations?: { id: string; returnId: string; signer: string; status: "needed" | "signed"; signedAt: string | null; preview?: string | null }[];
}): SignedCopy[] {
  const labels = new Map(input.returns.map((item) => [item.id, item.label]));
  const copies: SignedCopy[] = [];
  const covered = new Set<SignatureKind>();
  for (const packet of input.packets) {
    const where = labels.get(packet.returnId);
    const phase = signingPhase(packet.status, packet.signer);
    if (phase !== "signed") {
      const href = phase === "declined" ? null : signHref(packet.signUrl);
      copies.push({
        id: packet.id,
        returnId: packet.returnId,
        title: packet.templateName || "Document",
        detail: phase === "declined" ? "Ask the firm to send another copy." : "Needs your signature",
        href,
        external: Boolean(href),
        action: href ? "sign" : null,
        phase,
        preview: packet.preview,
        signedAt: null,
      });
      continue;
    }
    const when = packet.signedAt ? `Signed ${shortDate(packet.signedAt)}` : "Signed";
    const kind = coveredKind(packet.templateKind);
    packet.files.forEach((file, index) => {
      if (isAudit(file.name)) return;
      if (kind) covered.add(kind);
      copies.push({
        id: `${packet.id}-${index}`,
        returnId: packet.returnId,
        title: packet.templateName || file.name,
        detail: [where, when].filter(Boolean).join(" · "),
        href: `/files/packets/${packet.id}/${index}`,
        external: false,
        action: "download",
        phase: "signed",
        preview: packet.preview,
        signedAt: packet.signedAt,
      });
    });
  }
  for (const signature of input.signatures) {
    if (covered.has(signature.kind)) continue;
    copies.push({
      id: signature.id,
      returnId: null,
      title: signatureTitles[signature.kind],
      detail: `Signed ${shortDate(signature.signedAt)}`,
      href: `/files/signatures/${signature.id}`,
      external: false,
      action: "download",
      phase: "signed",
      preview: input.previewForKind(signature.kind),
      signedAt: signature.signedAt,
    });
  }
  for (const authorization of input.authorizations ?? []) {
    const where = labels.get(authorization.returnId);
    const pending = authorization.status === "needed";
    copies.push({
      id: authorization.id,
      returnId: authorization.returnId,
      title: `Form 8879 · ${authorization.signer}`,
      detail: pending ? "Needs your signature" : [where, authorization.signedAt ? `Signed ${shortDate(authorization.signedAt)}` : "Signed"].filter(Boolean).join(" · "),
      href: pending ? `/portal/documents?return=${authorization.returnId}#finished-return` : null,
      external: false,
      action: pending ? "sign" : null,
      phase: pending ? "needed" : "signed",
      preview: authorization.preview ?? null,
      signedAt: pending ? null : authorization.signedAt,
    });
  }
  return copies.sort((left, right) => phaseRank(left.phase) - phaseRank(right.phase) || (right.signedAt ?? "").localeCompare(left.signedAt ?? ""));
}

export function copiesForReturn(copies: SignedCopy[], returnId: string | null): SignedCopy[] {
  if (!returnId) return copies;
  return copies.filter((copy) => copy.returnId === returnId);
}
