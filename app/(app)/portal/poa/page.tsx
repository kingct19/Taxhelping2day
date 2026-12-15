import { PoaPanel } from "@/components/portal/poa-panel";
import { requireProfile } from "@/lib/auth";
import { clientServiceLines, poaKind, requiredPoaParties } from "@/lib/intake-forms";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function PoaPage() {
  const profile = await requireProfile("client");
  const store = getStore();
  const [signatures, returns] = await Promise.all([store.listSignatures(profile.id), store.listTeamReturns(profile.id)]);
  const open = returns.filter((item) => item.profileId === profile.id && !item.archivedAt && item.stage !== "canceled");
  const parties = requiredPoaParties(profile, clientServiceLines(open));

  return (
    <div className="grid gap-4">
      <header className="grid gap-1">
        <a className="text-sm underline" href="/portal/signatures">Documents</a>
        <h1 className="font-serif text-3xl">Power of attorney</h1>
      </header>
      {parties.length ? null : <p className="text-sm text-muted-foreground">Your services do not need a power of attorney.</p>}
      {parties.map((party) => (
        <PoaPanel
          key={party}
          profile={profile}
          party={party}
          signed={signatures.find((item) => item.kind === poaKind(party)) ?? null}
        />
      ))}
    </div>
  );
}
