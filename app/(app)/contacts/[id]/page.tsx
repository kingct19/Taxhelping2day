import { ActionForm, SubmitButton } from "@/components/action-form";
import { ArchiveContactButton } from "@/components/contacts/archive-contact-button";
import { BookkeepingSubscription } from "@/components/contacts/bookkeeping-subscription";
import { EngagementFeeCard } from "@/components/contacts/engagement-fee-card";
import { ClientFiles } from "@/components/contacts/client-files";
import { ClientHeader } from "@/components/contacts/client-header";
import { ClientOverview } from "@/components/contacts/client-overview";
import { ClientReturns } from "@/components/contacts/client-returns";
import { ClientSignatures } from "@/components/contacts/client-signatures";
import { ClientSummary } from "@/components/contacts/client-summary";
import { ClientTabs } from "@/components/contacts/client-tabs";
import { LockedSection } from "@/components/locked-section";
import { SubpageNav } from "@/components/subpage-nav";
import { effectiveAccess, isOwnerOrAdmin, type StaffAccess } from "@/lib/access";
import { resendInvite } from "@/lib/actions";
import { requireProfile } from "@/lib/auth";
import { clerkPhotosByEmail, shownAvatar } from "@/lib/clerk-photos";
import { isClientTab, partitionReturns, type ClientTab } from "@/lib/client-file";
import { catalogLabel, type FilingCatalog } from "@/lib/filing-catalog";
import { shortDate } from "@/lib/return-progress";
import { stages, type TeamReturn } from "@/lib/return-workflow";
import type { EngagementFee } from "@/lib/engagement-fee";
import { readBookkeepingSubscription } from "@/lib/integrations/bookkeeping-subscriptions";
import { readEngagementFee } from "@/lib/integrations/engagement-fee";
import type { InvoicingProvider } from "@/lib/integrations/invoicing-provider";
import { getStore } from "@/lib/store";
import type { ClientSubscription } from "@/lib/subscriptions";
import { filingTypesOf, type DocumentRecord, type EfileAuthorization, type FilingRecord, type IdentityNote, type Profile, type SignatureRecord } from "@/lib/types";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

function shownClient(client: Profile, access: StaffAccess): Profile {
  return {
    ...client,
    taxIdLast4: access.identity ? client.taxIdLast4 : null,
    intake: access.intake ? shownIntake(client.intake, access) : undefined,
  };
}

function shownIntake(intake: Profile["intake"], access: StaffAccess): Profile["intake"] {
  if (!intake || access.billing) return intake;
  return { ...intake, cardLast4: null, stripeCustomerId: null };
}

function chosenTab(value: string | undefined): ClientTab {
  return isClientTab(value) ? value : "overview";
}

export default async function ContactPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const staff = await requireProfile("staff");
  const access = effectiveAccess(staff);
  const { id } = await params;
  const query = await searchParams;
  const store = getStore();
  const stored = await store.getProfile(id);
  if (!stored || stored.role !== "client") {
    notFound();
  }
  const client = shownClient(stored, access);
  const [documents, signatures, identity, catalog, team, filings, authorizations] = await Promise.all([
    access.documents ? store.listDocuments(client.id) : Promise.resolve([]),
    access.signedForms ? store.listSignatures(client.id) : Promise.resolve([]),
    access.identity ? store.getIdentity(client.id) : Promise.resolve(null),
    store.getFilingCatalog(),
    store.listTeamReturns(),
    store.listFilings(),
    store.listAuthorizations(),
  ]);
  const returns = team.filter((item) => item.profileId === client.id);
  const returnIds = new Set(returns.map((item) => item.id));
  const clientFilings = filings.filter((item) => returnIds.has(item.returnId));
  const clientAuthorizations = authorizations.filter((item) => returnIds.has(item.returnId));
  const labels = Object.fromEntries(catalog.types.map((type) => [type.id, type.label]));
  const tab = chosenTab(query.tab);
  const { open, filed } = partitionReturns(returns);
  const signedCount = signatures.length + clientAuthorizations.filter((item) => item.status === "signed").length;
  const filing = filingTypesOf(client).map((type) => catalogLabel(catalog, type)).join(", ") || "Taxpayer";
  const name = client.name || client.email;
  const photos = await clerkPhotosByEmail([client.email]);
  const billing = tab === "overview" && access.billing && isOwnerOrAdmin(staff) ? await readBookkeepingSubscription(client.id) : null;
  const subscription = billing?.provider && (billing.subscription || open.some((item) => item.services.includes("bookkeeping")))
    ? { provider: billing.provider, current: billing.subscription, prices: { basic: catalog.rates.bookkeepingBasic, mid: catalog.rates.bookkeepingMid } }
    : null;
  const feeState = tab === "overview" && access.billing ? await readEngagementFee(client.id) : null;
  const fee = feeState ? { current: feeState, canRecordRefund: isOwnerOrAdmin(staff) } : null;

  return (
    <main className="mx-auto grid min-h-0 w-full max-w-6xl flex-1 content-start gap-4 overflow-auto px-4 py-4 md:px-6">
      <SubpageNav
        backHref="/contacts"
        backLabel="Back to contacts"
        crumbs={[{ href: "/contacts", label: "Contacts" }, { label: name }]}
      />
      <ClientHeader
        name={name}
        email={client.email}
        avatar={shownAvatar(client.id, client.avatarPath, client.email, photos)}
        filing={filing}
        phone={client.phone}
        since={shortDate(client.createdAt)}
        portal={client.portalAcceptedAt ? shortDate(client.portalAcceptedAt) : ""}
        stage={open[0]?.stage ?? null}
        deskHref={`/tasks?client=${client.id}`}
        conversationHref={`/inbox?id=${client.id}`}
        archived={Boolean(client.archivedAt)}
        actions={(
          <>
            {client.portalAcceptedAt || !client.email || client.archivedAt ? null : (
              <ActionForm action={resendInvite.bind(null, client.id)} className="grid gap-1">
                <SubmitButton variant="outline" size="sm" pendingLabel="Sending…">Resend invite</SubmitButton>
              </ActionForm>
            )}
            {isOwnerOrAdmin(staff) ? <ArchiveContactButton profileId={client.id} archived={Boolean(client.archivedAt)} /> : null}
          </>
        )}
      />
      <ClientSummary
        profileId={client.id}
        tab={tab}
        cards={[
          {
            tab: "returns",
            label: "Open returns",
            detail: open.length === 0 ? "None open" : open.length === 1 ? stages[open[0].stage] : `${open.length} in progress`,
            count: open.length,
          },
          {
            tab: "returns",
            label: "Filed years",
            detail: filed.length === 0 ? "None filed" : `${filed.length} filed`,
            count: filed.length,
          },
          {
            tab: "files",
            label: "Files",
            detail: !access.documents ? "Restricted" : documents.length === 0 ? "None uploaded" : `${documents.length} on file`,
            count: documents.length,
          },
          {
            tab: "signed",
            label: "Signed",
            detail: !access.signedForms ? "Restricted" : signedCount === 0 ? "Nothing signed" : `${signedCount} signed`,
            count: signedCount,
          },
        ]}
      />
      <ClientTabs tab={tab} profileId={client.id} />
      <ClientPanel
        tab={tab}
        client={client}
        catalog={catalog}
        labels={labels}
        returns={returns}
        documents={documents}
        signatures={signatures}
        identity={identity}
        filings={clientFilings}
        authorizations={clientAuthorizations}
        access={access}
        subscription={subscription}
        fee={fee}
      />
    </main>
  );
}

function ClientPanel({
  tab,
  client,
  catalog,
  labels,
  returns,
  documents,
  signatures,
  identity,
  filings,
  authorizations,
  access,
  subscription,
  fee,
}: {
  tab: ClientTab;
  client: Profile;
  catalog: FilingCatalog;
  labels: Record<string, string>;
  returns: TeamReturn[];
  documents: DocumentRecord[];
  signatures: SignatureRecord[];
  identity: IdentityNote | null;
  filings: FilingRecord[];
  authorizations: EfileAuthorization[];
  access: StaffAccess;
  subscription: { provider: InvoicingProvider; current: ClientSubscription | null; prices: { basic: number; mid: number } } | null;
  fee: { current: EngagementFee; canRecordRefund: boolean } | null;
}) {
  switch (tab) {
    case "overview":
      return (
        <div className="grid gap-4">
          {fee ? <EngagementFeeCard profileId={client.id} fee={fee.current} canRecordRefund={fee.canRecordRefund} /> : null}
          {subscription ? <BookkeepingSubscription profileId={client.id} provider={subscription.provider} subscription={subscription.current} prices={subscription.prices} /> : null}
          <ClientOverview
            profile={client}
            catalog={catalog}
            labels={labels}
            returns={returns}
            documents={documents}
            signatures={signatures}
            identity={identity}
            access={access}
          />
        </div>
      );
    case "returns":
      return (
        <ClientReturns
          profileId={client.id}
          taxpayerType={client.taxpayerType}
          returns={returns}
          filings={filings}
          labels={labels}
        />
      );
    case "files":
      if (!access.documents) return <LockedSection area="documents" />;
      return <ClientFiles profileId={client.id} documents={documents} />;
    case "signed":
      if (!access.signedForms) return <LockedSection area="signedForms" />;
      return (
        <ClientSignatures
          identityLocked={!access.identity}
          profileId={client.id}
          signatures={signatures}
          identity={identity}
          returns={returns}
          authorizations={authorizations}
        />
      );
    default: {
      const exhaustive: never = tab;
      return exhaustive;
    }
  }
}
