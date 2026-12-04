import { SignaturesBoard } from "@/components/portal/signatures-board";
import { requireProfile } from "@/lib/auth";
import { pickReturn } from "@/lib/client-home";
import { poaKind, requiredPoaParties, signedKind } from "@/lib/intake-forms";
import { packetDb, refreshProfileLetters } from "@/lib/docuseal";
import { engagementLetter, engagementLetterTitle } from "@/lib/engagement-letter";
import { signatureSections } from "@/lib/portal-signatures";
import { taxpayerTypeLabel } from "@/lib/types";
import { packetFiles } from "@/lib/smartdoc-prefill";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

type ClientPacket = {
  id: string;
  return_id: string;
  status: string;
  files: unknown;
  template_ref: string | null;
};

export default async function SignaturesPage() {
  const profile = await requireProfile("client");
  await refreshProfileLetters(profile.id);
  const store = getStore();
  const [signatures, returns, authorizations] = await Promise.all([
    store.listSignatures(profile.id),
    store.listTeamReturns(),
    store.listAuthorizations(),
  ]);
  const mine = returns.filter((item) => item.profileId === profile.id);
  const current = pickReturn(mine);
  const letter = await engagementLetter(mine.map((item) => item.id));
  const engagement = signatures.find((item) => item.kind === "engagement") ?? null;
  const poa = signatures.find((item) => item.kind === "poa") ?? null;
  const bank = signedKind(signatures, "bank");
  const rows = current ? authorizations.filter((item) => item.returnId === current.id && item.returnVersion === current.returnVersion) : [];
  const needed = rows.filter((item) => item.status === "needed");
  const signedAuth = rows.filter((item) => item.status === "signed");
  const poaParties = requiredPoaParties(profile).map((party) => ({
    party,
    signed: signedKind(signatures, poaKind(party)),
    ready: Boolean(profile.name && profile.address && profile.taxIdLast4 && profile.taxYears?.trim() && (party !== "spouse" || profile.spouseName.trim())),
  }));
  const poaVisible = poaParties.some((item) => !item.signed);
  const poaReady = poaParties.some((item) => !item.signed && item.ready);
  const db = packetDb();
  const packets = db && mine.length
    ? await db.from("signing_packets").select("id,return_id,status,files,template_ref").in("return_id", mine.map((item) => item.id))
    : null;
  if (packets?.error) throw packets.error;
  const packetRows = (packets?.data ?? []) as ClientPacket[];
  const names = new Map<string, { name: string; kind: string | null }>();
  if (db) {
    const templates = await db.from("signing_templates").select("id,name,kind");
    if (templates.error) throw templates.error;
    for (const template of templates.data ?? []) names.set(template.id, { name: template.name, kind: template.kind });
  }

  const letterPacket = letter.status === "unsigned" ? null : letter.packetId;
  const openLetter = letter.status === "sent" || letter.status === "opened" ? letter : null;
  const finishedLetter = letter.status === "signed" || letter.status === "declined" ? letter : null;
  const readyPoa = poaVisible && !poa && poaReady;
  const openPackets = packetRows.filter((packet) => packet.status !== "completed" && packet.id !== letterPacket);
  const donePackets = packetRows.filter((packet) => packet.status === "completed" && (packet.id !== letterPacket || !engagement));
  const sections = signatureSections({
    letterStatus: letter.status,
    hasEngagement: Boolean(engagement),
    hasCurrentReturn: Boolean(current),
    authorizationCount: rows.length,
    neededAuthorizationCount: needed.length,
    signedAuthorizationCount: signedAuth.length,
    poaVisible,
    hasPoa: poaParties.every((item) => item.signed),
    poaReady,
    openPacketCount: openPackets.length,
    donePacketCount: donePackets.length,
  });

  function packetTitle(packet: ClientPacket, fallback: string) {
    const item = mine.find((row) => row.id === packet.return_id);
    const template = packet.template_ref ? names.get(packet.template_ref) : undefined;
    if (item && template?.kind === "engagement") {
      return engagementLetterTitle({ name: profile.name, year: item.taxYear, type: taxpayerTypeLabel(item.taxpayerType).toLowerCase(), entity: item.entity });
    }
    return template?.name || fallback;
  }

  return (
    <SignaturesBoard
      openLetter={openLetter}
      finishedLetter={finishedLetter}
      engagement={engagement}
      efile={current && needed.length > 0 ? { profileId: profile.id, returnId: current.id, returnVersion: current.returnVersion, authorizations } : null}
      readyPoa={readyPoa}
      profile={profile}
      openPackets={openPackets.map((packet) => {
        const item = mine.find((row) => row.id === packet.return_id);
        return {
          id: packet.id,
          title: packetTitle(packet, "Document"),
          detail: `${item ? `${item.entity} · ${item.taxYear} · ` : ""}${packet.status}`,
        };
      })}
      signedAuthorizations={signedAuth}
      doneFiles={donePackets.flatMap((packet) =>
        packetFiles(packet.files).map((file, index) => ({
          id: packet.id,
          index,
          title: packetTitle(packet, "Signed document"),
          name: file.name,
        })),
      )}
      poa={poa}
      bank={bank}
      poaParties={poaParties}
      showIntake
      sections={{
        ...sections,
        ready: sections.ready || !bank || poaParties.some((item) => !item.signed),
        completed: sections.completed || Boolean(bank) || poaParties.some((item) => item.signed),
        empty: false,
      }}
    />
  );
}
