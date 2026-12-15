import Link from "next/link";
import { cookies } from "next/headers";
import { CancelReturnButton } from "@/components/portal/cancel-return-button";
import { IncomeScopeForm } from "@/components/portal/income-scope-form";
import { IntakeForms } from "@/components/portal/intake-forms";
import { FinalReturn, FinishedReturn } from "@/components/portal/finished-return";
import { PaymentDue } from "@/components/portal/payment-due";
import { decodeView, viewCookie } from "@/lib/view-cookie";
import { FileReturnDialog } from "@/components/portal/file-return-dialog";
import { Button } from "@/components/ui/button";
import { RequirementCards } from "@/components/portal/requirement-cards";
import { ReturnDocuments } from "@/components/portal/return-documents";
import { ReturnList } from "@/components/portal/return-list";
import { requireProfile } from "@/lib/auth";
import { packetDb, refreshProfileLetters, templatePreviewUrls } from "@/lib/docuseal";
import { returnDataFormReady } from "@/lib/data-wizard";
import { intakeFormRows, type IntakePacket } from "@/lib/intake-portal";
import { packetSigners } from "@/lib/smartdoc-prefill";
import { currentFilingYear } from "@/lib/automations";
import { clientProgress, deriveClientStage, documentsForReturn, engagementName, requirementCards, returnVersionSigned } from "@/lib/client-home";
import { clerkPhotosByEmail } from "@/lib/clerk-photos";
import { documentBucket, returnBucket, returnSummary, workerFor } from "@/lib/portal-documents";
import { requestThreads } from "@/lib/request-thread";
import { serviceWorkDetail, serviceWorkItems, serviceWorkLabel, serviceWorkStateLabel, serviceWorkTone } from "@/lib/return-desk";
import { clientMayCancel, engagementHasTaxReturn } from "@/lib/return-workflow";
import { seasonFor, serviceDocumentRequests, serviceSeasonFor } from "@/lib/season";
import { invoicePaymentUrls } from "@/lib/integrations/invoicing";
import { deliveredReturn } from "@/lib/return-delivery";
import type { Household } from "@/lib/client-intake";
import { formatDollars } from "@/lib/return-progress";
import { invoiceForGate } from "@/lib/types";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ return?: string }> }) {
  const { return: requested } = await searchParams;
  const savedReturn = decodeView((await cookies()).get(viewCookie.portalReturn)?.value);
  const profile = await requireProfile("client");
  await refreshProfileLetters(profile.id);
  const store = getStore();
  const returns = await store.listTeamReturns(profile.id);
  const ownIds = returns.map((item) => item.id);
  const [documents, messages, catalog, signatures, taxFilings, invoices, authorizations] = await Promise.all([
    store.listDocuments(profile.id),
    store.listMessages(profile.id),
    store.getFilingCatalog(),
    store.listSignatures(profile.id),
    store.listFilings(ownIds),
    store.listInvoices(ownIds),
    store.listAuthorizations(ownIds),
  ]);
  const own = returns
    .filter((item) => item.profileId === profile.id && !item.archivedAt)
    .sort((left, right) => Number(left.stage === "canceled") - Number(right.stage === "canceled") || right.taxYear - left.taxYear || left.id.localeCompare(right.id));
  const ownerIds = [...new Set(own.flatMap((item) => (item.owner ? [item.owner] : [])))];
  const ownerProfiles = await Promise.all(ownerIds.map((id) => store.getProfile(id)));
  const owners = new Map(ownerProfiles.flatMap((person) => (person ? [[person.id, person] as const] : [])));
  const photos = await clerkPhotosByEmail(ownerProfiles.flatMap((person) => (person ? [person.email] : [])));
  const years = [...new Set(own.map((item) => item.taxYear))];
  if (years.length === 0) years.push(currentFilingYear());
  const filingYear = currentFilingYear();
  const choiceYears = [...new Set([filingYear + 1, filingYear, filingYear - 1, filingYear - 2, filingYear - 3, filingYear - 4, filingYear - 5, filingYear - 6, ...own.map((item) => item.taxYear)])].sort((left, right) => right - left);
  const choiceTypes = catalog.types.filter((type) => !type.retired).map((type) => ({ id: type.id, label: type.label, form: type.form }));
  const taken = own.filter((item) => item.stage !== "canceled").map((item) => ({ year: item.taxYear, typeId: item.filingTypeId || item.taxpayerType }));
  const sections = years.map((year) => {
    const inYear = own.filter((item) => item.taxYear === year);
    const filings = inYear.map((item) => {
      const typeId = item.filingTypeId || item.taxpayerType;
      const taxReturn = engagementHasTaxReturn(item.services);
      const name = engagementName(item, catalog);
      const threads = requestThreads(messages.filter((message) => message.returnId === item.id));
      const scoped = documentsForReturn(item.id, documents, messages);
      const attachmentIds = messages
        .filter((message) => message.returnId === item.id)
        .flatMap((message) => message.attachments.flatMap((file) => (file.documentId ? [file.documentId] : [])));
      const shared = {
        profile,
        documents: scoped,
        threads,
        attachmentIds,
        catalog,
        intake: { answered: true as const, needs: item.desk.filingNeeds },
        returnId: item.id,
        overrides: item.desk.documentOverrides,
      };
      const cards = taxReturn
        ? [
            ...requirementCards({ ...shared, types: [typeId], scope: "standard" }),
            ...requirementCards({ ...shared, types: [typeId], scope: "extras" }),
          ]
        : requirementCards({ ...shared, requests: serviceDocumentRequests(item.services) });
      const bucket = returnBucket(cards);
      const dataReady = taxReturn ? returnDataFormReady(profile, item.desk, item.taxpayerType) : Boolean(item.desk.serviceSavedAt);
      const season = taxReturn
        ? seasonFor(
            profile,
            signatures,
            scoped,
            { answered: item.desk.intakeAnswered, needs: item.desk.filingNeeds },
            catalog,
            { threads, filingTypeId: typeId, overrides: item.desk.documentOverrides },
            dataReady,
          )
        : serviceSeasonFor(profile, signatures, scoped, threads, Boolean(item.desk.serviceSavedAt), item.services, item.desk.documentOverrides);
      const stage = deriveClientStage({
        returnStage: item.stage,
        filings: taxFilings.filter((filing) => filing.returnId === item.id),
        season,
      });
      const signed = returnVersionSigned(authorizations, item.id, item.returnVersion);
      const progress = clientProgress({
        returnStage: item.stage,
        filings: taxFilings.filter((filing) => filing.returnId === item.id),
        season,
        invoiceStatus: invoiceForGate(invoices.filter((invoice) => invoice.returnId === item.id))?.status ?? null,
        signed,
        taxReturn,
      });
      const worker = workerFor(item.owner, owners);
      const work = serviceWorkItems(item.services, item.desk.serviceChoices, item.desk.serviceWork).map((row) => ({
        id: row.id,
        label: serviceWorkLabel(row.id),
        status: serviceWorkStateLabel(row.state),
        detail: serviceWorkDetail(row.state),
        tone: serviceWorkTone(row.state),
        state: row.state,
      }));
      return {
        id: item.id,
        heading: name.form ? `${year} · ${name.label} · Form ${name.form}` : `${year} · ${name.label}`,
        taxReturn,
        title: `${year} ${name.label}`,
        form: name.form,
        bucket,
        stage,
        progress,
        canceled: item.stage === "canceled",
        canCancel: clientMayCancel(item.stage),
        returnVersion: item.returnVersion,
        signed,
        worker: { ...worker, imageUrl: photos.get(worker.email.toLowerCase()) ?? null },
        need: cards.filter((card) => documentBucket(card.status) === "need"),
        review: cards.filter((card) => documentBucket(card.status) === "review"),
        complete: cards.filter((card) => documentBucket(card.status) === "complete"),
        individual: item.taxpayerType === "individual",
        taxpayerType: item.taxpayerType,
        dataReady,
        intakeOpen: stage === "getting_started" || stage === "sign_agreement",
        needs: item.desk.filingNeeds,
        work,
      };
    });
    return { year, returns: filings };
  });
  const filings = sections.flatMap((section) => section.returns);
  const selected = filings.find((item) => item.id === requested) ?? filings.find((item) => item.id === savedReturn) ?? filings.find((item) => item.bucket === "need") ?? filings[0] ?? null;
  const sentInvoice = selected ? invoices.find((invoice) => invoice.returnId === selected.id && invoice.status === "sent") ?? null : null;
  const paymentUrl = sentInvoice ? (await invoicePaymentUrls([sentInvoice.returnId])).get(sentInvoice.returnId) ?? null : null;
  const delivery = selected ? deliveredReturn(messages, selected.id) : null;
  const deliveryFile = delivery?.documentId ? documents.find((document) => document.id === delivery.documentId) ?? null : null;
  const finished = selected?.taxReturn && selected.stage === "review_sign" ? (
    <FinishedReturn
      filename={deliveryFile?.filename ?? null}
      fileId={deliveryFile?.id ?? null}
      profileId={profile.id}
      returnId={selected.id}
      returnVersion={selected.returnVersion}
      authorizations={authorizations}
      signerNames={{ taxpayer: profile.name, spouse: profile.spouseName }}
    />
  ) : selected?.taxReturn && selected.stage === "completed" && deliveryFile ? (
    <FinalReturn filename={deliveryFile.filename} fileId={deliveryFile.id} />
  ) : null;
  const payment = sentInvoice ? (
    <PaymentDue
      amount={`$${formatDollars(sentInvoice.amountCents)}`}
      title={selected?.title ?? "Invoice"}
      detail={sentInvoice.instructions || (paymentUrl ? "Pay on the secure invoice page. This portal does not charge a card." : "The firm emailed this invoice. Pay from that email. This portal does not charge a card.")}
      href={paymentUrl}
    />
  ) : null;
  const needCount = selected?.need.length ?? 0;
  const reviewCount = selected?.review.length ?? 0;
  const completeCount = selected?.complete.length ?? 0;
  const defaultTab = needCount > 0 ? "need" : reviewCount > 0 ? "review" : "complete";
  const intake = selected && selected.intakeOpen ? (
    <IntakeForms rows={await intakeRows(selected.id, selected.taxpayerType, profile, selected.dataReady, !selected.taxReturn)} />
  ) : null;

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="font-serif text-3xl">Returns/Services</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Each year is its own file. A tax return follows the steps on that file. Any other service is shown with where the work stands.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button nativeButton={false} className="bg-[#c6a15a]! text-white! hover:bg-[#b08d45]! dark:bg-[#c6a15a]! dark:text-white! dark:hover:bg-[#d4b56e]!" render={<Link href="/portal/services" />}>Add a service</Button>
          {choiceTypes.length > 0 ? (
            <FileReturnDialog years={choiceYears} types={choiceTypes} taken={taken} defaultYear={filingYear} />
          ) : null}
        </div>
      </header>
      {selected ? (
        <div className="grid min-w-0 items-start gap-4 *:min-w-0 lg:grid-cols-[17rem_minmax(0,1fr)]">
          <ReturnList
            selectedId={selected.id}
            items={filings.map((item) => ({
              id: item.id,
              title: item.title,
              form: item.form,
              canceled: item.canceled,
              need: item.need.length,
              review: item.review.length,
              complete: item.complete.length,
              paymentDue: invoices.some((invoice) => invoice.returnId === item.id && invoice.status === "sent"),
              intake: item.intakeOpen,
              work: item.work.map((row) => ({ label: row.label, status: row.status, tone: row.tone })),
              worker: item.worker,
            }))}
          />
          <ReturnDocuments
            returnId={selected.id}
            defaultTab={defaultTab}
            heading={selected.heading}
            canceled={selected.canceled}
            stage={selected.stage}
            signed={selected.signed}
            progress={selected.progress}
            summary={returnSummary(needCount, reviewCount, completeCount)}
            worker={selected.worker}
            cancel={selected.canCancel ? <CancelReturnButton returnId={selected.id} label={selected.heading} /> : null}
            payment={payment}
            finished={finished}
            counts={{ need: needCount, review: reviewCount, complete: completeCount }}
            intake={intake}
            work={selected.work}
            cards={catalog.serviceCards}
            taxReturn={selected.taxReturn}
            panels={{
              need: (
                <div className="grid gap-4">
                  {selected.taxReturn && selected.individual ? <IncomeScopeForm returnId={selected.id} needs={selected.needs} /> : null}
                  {needCount === 0 ? (
                    <p className="text-sm text-muted-foreground">Nothing is waiting on a file.</p>
                  ) : (
                    <RequirementCards cards={selected.need} />
                  )}
                </div>
              ),
              review: reviewCount === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing is with the firm right now.</p>
              ) : (
                <RequirementCards cards={selected.review} />
              ),
              complete: completeCount === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing is finished yet. Accepted records show up here.</p>
              ) : (
                <RequirementCards cards={selected.complete} />
              ),
            }}
          />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">You have no open work. Add a service, or file a return, to start.</p>
      )}
    </div>
  );
}

type PacketRow = {
  id: string;
  template_id: number | null;
  template_ref: string | null;
  status: string;
  sign_url: string | null;
  sent_at: string | null;
  signer_states: unknown;
};

async function intakeRows(returnId: string, taxpayerType: string, household: Household, dataReady: boolean, serviceOnly: boolean) {
  const { spouseName, intake } = household;
  const db = packetDb();
  const dataHref = serviceOnly ? `/portal/services/${returnId}` : `/portal/data/${returnId}`;
  if (!db) return intakeFormRows({ dataReady, dataHref, taxpayerType, spouseName, intake, packets: [], serviceOnly });
  const [packetsResult, templatesResult, previews] = await Promise.all([
    db.from("signing_packets").select("id,template_id,template_ref,status,sign_url,sent_at,signer_states").eq("return_id", returnId),
    db.from("signing_templates").select("id,name,kind,docuseal_template_id"),
    templatePreviewUrls(),
  ]);
  if (packetsResult.error) throw packetsResult.error;
  if (templatesResult.error) throw templatesResult.error;
  const templates = (templatesResult.data ?? []) as { id: string; name: string; kind: string | null; docuseal_template_id: number | null }[];
  const envTemplate = Number(process.env.DOCUSEAL_ENGAGEMENT_TEMPLATE_ID);
  const previewFor = (template: { docuseal_template_id: number | null } | undefined) =>
    template?.docuseal_template_id ? previews.get(template.docuseal_template_id) ?? null : null;
  const packets = ((packetsResult.data ?? []) as PacketRow[]).map((packet): IntakePacket => {
    const listed = packet.template_ref ? templates.find((template) => template.id === packet.template_ref) : undefined;
    const byDocuseal = templates.find((template) => template.docuseal_template_id === packet.template_id);
    const template = listed ?? byDocuseal;
    const templateKind = template?.kind || (envTemplate > 0 && packet.template_id === envTemplate ? "engagement" : null);
    return {
      id: packet.id,
      templateKind,
      status: packet.status,
      signUrl: packet.sign_url,
      sentAt: packet.sent_at,
      preview: previewFor(template),
      signer: packetSigners(packet.signer_states)[0],
    };
  });
  return intakeFormRows({
    dataReady,
    dataHref,
    taxpayerType,
    spouseName,
    intake,
    serviceOnly,
    packets,
    previewForKind: (kind) => previewFor(templates.find((template) => template.kind === kind || (kind === "data" && /data form|intake/i.test(template.name)))),
  });
}
