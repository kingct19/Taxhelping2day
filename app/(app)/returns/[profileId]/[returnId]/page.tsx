import { LockedSection } from "@/components/locked-section";
import { ActivityTab } from "@/components/return-workspace/activity-tab";
import { DocumentsTab } from "@/components/return-workspace/documents-tab";
import { FilingTab } from "@/components/return-workspace/filing-tab";
import { FormsTab } from "@/components/return-workspace/forms-tab";
import { ServiceWorkPanel, type ServiceWorkView } from "@/components/portal/service-work-panel";
import { OverviewTab } from "@/components/return-workspace/overview-tab";
import { PreparationTab } from "@/components/return-workspace/preparation-tab";
import { ReturnBanner } from "@/components/return-workspace/return-banner";
import { ReturnHeader } from "@/components/return-workspace/return-header";
import { ReturnPanelFade } from "@/components/return-workspace/panel-fade";
import { ReturnProgress } from "@/components/return-workspace/return-progress";
import { ReturnTabs } from "@/components/return-workspace/return-tabs";
import { ReviewTab } from "@/components/return-workspace/review-tab";
import { SubpageNav } from "@/components/subpage-nav";
import { advanceEngagement, openNextYear, reopenStaffReturn, saveReturnWorkflow, sendBackEngagement, setServiceWork } from "@/lib/actions";
import { retryIntegrationPushes } from "@/lib/integration-actions";
import { effectiveAccess, isOwnerOrAdmin, withoutFileDetails, type StaffAccess } from "@/lib/access";
import { requireProfile } from "@/lib/auth";
import { clerkDirectoryByEmail, shownAvatar } from "@/lib/clerk-photos";
import { refreshOpenPackets } from "@/lib/docuseal";
import { engagementLetter } from "@/lib/engagement-letter";
import { missingOrganizer, requestsFor, type GateInput } from "@/lib/engagement";
import { documentSetRows } from "@/lib/season";
import { requestThreads } from "@/lib/request-thread";
import { serviceWorkDetail, serviceWorkItems, serviceWorkLabel, serviceWorkStateLabel, serviceWorkTone } from "@/lib/return-desk";
import type { ServiceCard } from "@/lib/service-cards";
import { documentEntries } from "@/lib/return-documents";
import { deliveredReturn } from "@/lib/return-delivery";
import { advanceOffer, blockerLines, isReturnTab, sendBackOffer, visibleReturnTabs, type ReturnTab } from "@/lib/return-progress";
import { getReturnWorkflowState } from "@/lib/return-readiness";
import { taxpayerTypeLabel } from "@/lib/types";
import { engagementHasTaxReturn, shownStage, type Stage } from "@/lib/return-workflow";
import { firmEmailReady } from "@/lib/integrations/resend";
import { billingDesk, refreshInvoice } from "@/lib/integrations/invoicing";
import { integrationAlerts } from "@/lib/integrations/sync";
import type { BillingDesk } from "@/lib/integrations/invoicing-provider";
import { getStore } from "@/lib/store";
import { isActiveStaff } from "@/lib/teammates";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ profileId: string; returnId: string }>;
  searchParams: Promise<{ conflict?: string; tab?: string; file?: string }>;
}) {
  const staff = await requireProfile("staff");
  const { profileId, returnId } = await params;
  const query = await searchParams;
  await refreshOpenPackets([returnId]);
  await refreshInvoice(returnId);
  const store = getStore();
  const [team, documents, signatures, messages, profiles, filings, authorizations, invoices, catalog, firmTags, returnTags] = await Promise.all([
    store.listTeamReturns(),
    store.listDocuments(profileId),
    store.listSignatures(profileId),
    store.listMessages(profileId),
    store.listProfiles(),
    store.listFilings(returnId),
    store.listAuthorizations(returnId),
    store.listInvoices(returnId),
    store.getFilingCatalog(),
    store.listTags(),
    store.listReturnTags(),
  ]);
  const item = team.find((row) => row.id === returnId && row.profileId === profileId);
  const client = profiles.find((person) => person.id === profileId);
  if (!item || !client) notFound();

  const staffProfiles = profiles.filter((person) => isActiveStaff(person));
  const { photos, names: clerkNames } = await clerkDirectoryByEmail([client.email, ...staffProfiles.map((person) => person.email)]);
  const displayName = (person: { name: string; email: string }) => person.name.trim() || clerkNames.get(person.email.trim().toLowerCase()) || person.email;
  const authors = new Map(profiles.map((person) => [person.id, displayName(person)]));
  const returnMessages = messages.filter((message) => message.returnId === returnId);
  const threads = requestThreads(returnMessages);
  const invoice = invoices[0] ?? null;
  const stage = shownStage(item);
  const letter = await engagementLetter([returnId]);
  const gate: GateInput = {
    workflow: stage === item.stage ? item : { ...item, stage },
    profile: client,
    signatures,
    threads,
    authorizations,
    invoice,
    filings,
    note: "",
    catalog,
    letter: letter.status,
  };
  const sentDocumentId = deliveredReturn(returnMessages, returnId)?.documentId;
  const sentDocument = sentDocumentId ? documents.find((document) => document.id === sentDocumentId) : null;
  const sentFile = sentDocument ? { id: sentDocument.id, filename: sentDocument.filename } : null;
  const work = serviceWorkItems(item.services, item.desk.serviceChoices, item.desk.serviceWork).map((row) => ({
    id: row.id,
    label: serviceWorkLabel(row.id),
    status: serviceWorkStateLabel(row.state),
    detail: serviceWorkDetail(row.state),
    tone: serviceWorkTone(row.state),
    state: row.state,
  }));
  const requestedTab: ReturnTab = isReturnTab(query.tab) ? query.tab : "overview";
  const tab: ReturnTab = requestedTab === "service" && work.length === 0 ? "overview" : requestedTab;
  const offer = advanceOffer(gate);
  const back = sendBackOffer(gate);
  const workflowState = getReturnWorkflowState(gate);
  const advanceAction = advanceEngagement.bind(null, item.id, item.revision);
  const sendBackAction = sendBackEngagement.bind(null, item.id, item.revision);
  const openYearAction = item.stage === "renewal" ? openNextYear.bind(null, profileId, returnId) : null;
  const entries = documentEntries({
    returnId,
    stage: item.stage,
    taxpayerType: item.taxpayerType,
    documents,
    signatures,
    threads,
    messages,
    authors,
    canRemind: await firmEmailReady(),
    desk: item.desk,
  });
  const access = effectiveAccess(staff);
  const shownEntries = entries.map((entry) => {
    const allowed = entry.group === "signed" ? access.signedForms : access.documents;
    return allowed ? entry : { ...entry, previewHref: null, downloadHref: null, fileId: null, contentType: null };
  });
  const shownInvoice = access.billing ? invoice : null;
  const clientName = client.name || client.email || "Unnamed customer";
  const [alerts, billing] = await Promise.all([
    integrationAlerts(profileId, returnId),
    access.billing ? billingDesk(profileId, returnId) : null,
  ]);
  const shownMessages = withoutFileDetails(returnMessages, access);
  const teammates = staffProfiles.map((person) => ({
    id: person.id,
    name: displayName(person),
    avatar: shownAvatar(person.id, person.avatarPath, person.email, photos),
  }));
  const face = (id: string | null): { name: string; avatar: string | null } => {
    const person = id ? profiles.find((row) => row.id === id) : undefined;
    if (!person) return { name: "Unassigned", avatar: null };
    return {
      name: displayName(person),
      avatar: shownAvatar(person.id, person.avatarPath, person.email, photos),
    };
  };
  const preparerFace = face(item.owner);
  const reviewerFace = face(item.reviewerId);
  const yearLabel = `${item.taxYear} ${taxpayerTypeLabel(item.taxpayerType).toLowerCase()} return`;

  return (
    <main className="mx-auto grid w-full max-w-6xl content-start gap-4 overflow-auto px-4 py-4 md:px-6">
      <SubpageNav
        backHref="/returns"
        backLabel="Back to returns/services"
        crumbs={[{ href: "/returns", label: "Returns/Services" }, { label: `${item.taxYear} ${taxpayerTypeLabel(item.taxpayerType)}` }]}
      />
      {query.conflict ? (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          This return changed before you saved. Refresh and apply the change again.
        </p>
      ) : null}
      <ReturnHeader
        clientName={clientName}
        avatar={shownAvatar(client.id, client.avatarPath, client.email, photos)}
        yearLabel={yearLabel}
        email={client.email}
        reviewerId={item.reviewerId ?? ""}
        due={item.due}
        stage={stage}
        waitingOn={stage === "canceled" ? null : item.waitingOn}
        assignAction={saveReturnWorkflow.bind(null, item.id, item.revision)}
        advanceAction={offer ? advanceAction : null}
        advanceLabel={offer?.label ?? null}
        advanceNeedsNote={offer?.needsNote ?? false}
        sendBackAction={back ? sendBackAction : null}
        sendBackLabel={back?.label ?? null}
        openYearAction={openYearAction}
        contactHref={`/contacts/${profileId}`}
        teammates={teammates}
        ownerId={item.owner ?? ""}
        nextAction={stage === "canceled" ? "This file is canceled." : item.nextAction}
        readiness={workflowState.overall}
        profileId={profileId}
        returnId={returnId}
        revision={item.revision}
        source={item.source}
        services={item.services}
        serviceChoices={item.desk.serviceChoices}
        invoice={shownInvoice}
        billing={billing}
        canSendInvoice={billing !== null && isOwnerOrAdmin(staff)}
        billingLocked={!access.billing}
        appliedTags={firmTags.filter((tag) => returnTags.some((row) => row.returnId === returnId && row.tagId === tag.id))}
        tagCatalog={firmTags}
      />
      {alerts.length > 0 ? (
        <form action={retryIntegrationPushes} className="grid gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
          <p>Monday, Drive, or the invoicing account did not get the latest update.</p>
          <ul>
            {alerts.map((alert) => <li key={`${alert.provider}-${alert.action}-${alert.subjectId}`}>{alert.error}</li>)}
          </ul>
          <input type="hidden" name="profileId" value={profileId} />
          <input type="hidden" name="returnId" value={returnId} />
          <button type="submit" className="w-fit text-sm font-medium underline">Retry</button>
        </form>
      ) : null}
      <ReturnProgress
        steps={workflowState.stages}
        operational={stage}
        profileId={profileId}
        returnId={returnId}
        invoice={shownInvoice}
        billing={billing}
        canSendInvoice={billing !== null && isOwnerOrAdmin(staff)}
        billingLocked={!access.billing}
      />
      <ReturnTabs tab={tab} tabs={visibleReturnTabs(work.length > 0)} profileId={profileId} returnId={returnId} />
      <ReturnPanelFade panel={tab} mode="wait">
      <ReturnPanel
        tab={tab}
        profileId={profileId}
        returnId={returnId}
        gate={gate}
        preparer={preparerFace.name}
        reviewer={reviewerFace.name}
        invoice={shownInvoice}
        billing={billing}
        canSendInvoice={billing !== null && isOwnerOrAdmin(staff)}
        access={access}
        messages={shownMessages}
        sentFile={access.documents ? sentFile : null}
        authors={authors}
        workflowState={workflowState}
        teammates={teammates}
        entries={shownEntries}
        fileId={query.file ?? null}
        showOrganizer={item.stage === "documents" && missingOrganizer(item.filingTypeId || item.taxpayerType, threads, item.desk, catalog, client, item.services).length > 0}
        email={client.email}
        filings={filings}
        authorizations={authorizations}
        advanceAction={advanceAction}
        sendBackAction={sendBackAction}
        openYearAction={openYearAction}
        reopenAction={reopenStaffReturn.bind(null, item.id, item.revision)}
        stage={stage}
        blocker={blockerLines(gate)[0] ?? null}
        offer={offer}
        work={work}
        cards={catalog.serviceCards}
        taxReturn={engagementHasTaxReturn(item.services)}
        workAction={setServiceWork.bind(null, item.id, item.revision)}
      />
      </ReturnPanelFade>
    </main>
  );
}

function ReturnPanel({
  tab,
  profileId,
  returnId,
  gate,
  preparer,
  reviewer,
  invoice,
  billing,
  canSendInvoice,
  access,
  messages,
  sentFile,
  authors,
  workflowState,
  teammates,
  entries,
  fileId,
  showOrganizer,
  email,
  filings,
  advanceAction,
  sendBackAction,
  openYearAction,
  reopenAction,
  stage,
  blocker,
  offer,
  work,
  cards,
  taxReturn,
  workAction,
}: {
  tab: ReturnTab;
  profileId: string;
  returnId: string;
  gate: GateInput;
  preparer: string;
  reviewer: string;
  invoice: GateInput["invoice"];
  billing: BillingDesk | null;
  canSendInvoice: boolean;
  access: StaffAccess;
  messages: Parameters<typeof ActivityTab>[0]["messages"];
  sentFile: { id: string; filename: string } | null;
  authors: Map<string, string>;
  workflowState: ReturnType<typeof getReturnWorkflowState>;
  teammates: { id: string; name: string; avatar: string | null }[];
  entries: ReturnType<typeof documentEntries>;
  fileId: string | null;
  showOrganizer: boolean;
  email: string;
  filings: GateInput["filings"];
  authorizations: GateInput["authorizations"];
  advanceAction: (data: FormData) => Promise<void>;
  sendBackAction: (data: FormData) => Promise<void>;
  openYearAction: (() => Promise<void>) | null;
  reopenAction: () => Promise<void>;
  stage: Stage;
  blocker: string | null;
  offer: { label: string; needsNote: boolean } | null;
  work: ServiceWorkView[];
  cards: ServiceCard[];
  taxReturn: boolean;
  workAction: (data: FormData) => Promise<void>;
}) {
  switch (tab) {
    case "overview":
      return (
        <OverviewTab
          profileId={profileId}
          returnId={returnId}
          state={workflowState}
          messages={messages}
          authors={authors}
          invoice={invoice}
          notice={
            <>
              <ReturnBanner
                stage={stage}
                blocker={blocker}
                advanceAction={offer ? advanceAction : null}
                advanceLabel={offer?.label ?? null}
                advanceNeedsNote={offer?.needsNote ?? false}
                openYearAction={openYearAction}
                reopenAction={reopenAction}
              />
              <ServiceWorkPanel
                audience="staff"
                taxReturn={taxReturn}
                action={workAction}
                items={work}
                cards={cards}
              />
            </>
          }
          billing={billing}
          canSendInvoice={canSendInvoice}
          billingLocked={!access.billing}
        />
      );
    case "service":
      return (
        <ServiceWorkPanel
          audience="staff"
          taxReturn={taxReturn}
          action={workAction}
          items={work}
          cards={cards}
        />
      );
    case "forms":
      if (!access.signedForms) return <LockedSection area="signedForms" />;
      return (
        <FormsTab
          profileId={profileId}
          returnId={returnId}
          email={email}
          profile={gate.profile}
          letter={gate.letter}
          signatures={gate.signatures}
          desk={gate.workflow.desk}
          taxpayerType={gate.workflow.taxpayerType}
          services={gate.workflow.services}
        />
      );
    case "documents":
      if (!access.documents) return <LockedSection area="documents" />;
      return (
        <DocumentsTab
          profileId={profileId}
          returnId={returnId}
          revision={gate.workflow.revision}
          entries={entries}
          fileId={fileId}
          showOrganizer={showOrganizer}
          documentSet={documentSetRows(
            requestsFor(gate.workflow.filingTypeId || gate.workflow.taxpayerType, { ...gate.workflow.desk, documentOverrides: undefined }, gate.catalog, gate.profile, gate.workflow.services),
            gate.workflow.desk.documentOverrides,
          )}
        />
      );
    case "preparation":
      return (
        <PreparationTab
          profileId={profileId}
          returnId={returnId}
          gate={gate}
          preparer={preparer}
          files={entries}
          teammates={teammates}
          advanceAction={advanceAction}
        />
      );
    case "review":
      return (
        <ReviewTab
          profileId={profileId}
          returnId={returnId}
          gate={gate}
          reviewer={reviewer}
          teammates={teammates}
          messages={messages}
          sentFile={sentFile}
          advanceAction={advanceAction}
          sendBackAction={sendBackAction}
        />
      );
    case "filing":
      return (
        <FilingTab
          profileId={profileId}
          returnId={returnId}
          gate={gate}
          filings={filings}
          invoice={invoice}
          preparer={preparer}
          advanceAction={advanceAction}
          sendBackAction={sendBackAction}
          openYearAction={openYearAction}
        />
      );
    case "activity":
      return <ActivityTab messages={messages} authors={authors} />;
    default: {
      const exhaustive: never = tab;
      return exhaustive;
    }
  }
}
