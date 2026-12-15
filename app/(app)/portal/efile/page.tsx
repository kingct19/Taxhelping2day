import { EfilePanel } from "@/components/efile-panel";
import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function EfilePage() {
  const profile = await requireProfile("client");
  const store = getStore();
  const returns = await store.listReturns(profile.id);
  const authorizations = await store.listAuthorizations(returns.map((item) => item.id));
  const ready = returns.filter((item) => authorizations.some((authorization) => authorization.returnId === item.id && authorization.returnVersion === item.returnVersion && authorization.status === "needed"));

  return (
    <>
      <Link className="text-sm underline" href="/portal/signatures">Documents</Link>
      <h1 className="font-serif text-3xl">Sign the return</h1>
      <p className="max-w-2xl text-sm text-muted-foreground">Sign the finished return. That signature lets the firm e-file that version.</p>
      {ready.length === 0 ? <p className="text-sm text-muted-foreground">Nothing is waiting for a signature.</p> : null}
      {ready.map((item) => (
        <section key={item.id} className="grid gap-3">
          <h2 className="font-medium">{item.taxYear} · {item.entity}</h2>
          <EfilePanel
            mode="client"
            profileId={profile.id}
            returnId={item.id}
            returnVersion={item.returnVersion}
            authorizations={authorizations}
            signerNames={{ taxpayer: profile.name, spouse: profile.spouseName }}
          />
        </section>
      ))}
    </>
  );
}
