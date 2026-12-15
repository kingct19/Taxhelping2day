import Image from "next/image";
import Link from "next/link";
import { ArrowRightIcon, ClockIcon, FileTextIcon, LightbulbIcon, UserRoundIcon } from "lucide-react";
import { FinishedReturn } from "@/components/portal/finished-return";
import { PaymentDue } from "@/components/portal/payment-due";
import { PortalAvatar } from "@/components/portal/portal-avatar";
import { ReplyHours } from "@/components/portal/reply-hours";
import { StageChecklist } from "@/components/portal/stage-checklist";
import { ActivityTimeline, type ActivityItem } from "@/components/return-workspace/activity-timeline";
import { LiniqoEmpty, liniqo } from "@/components/liniqo-empty";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  clientActions,
  clientFirstName,
  clientProgress,
  returnVersionSigned,
  documentsForReturn,
  engagementName,
  firmRequestedPoa,
  pickReturn,
  returnClientStatus,
  returnHoldsUpload,
  type LetterSnapshot,
} from "@/lib/client-home";
import { returnDataFormReady } from "@/lib/data-wizard";
import { emptyIntake } from "@/lib/filing-needs";
import { clientServiceLines } from "@/lib/intake-forms";
import { seasonFor, serviceSeasonFor } from "@/lib/season";
import { engagementHasTaxReturn } from "@/lib/return-workflow";
import { refreshProfileLetters } from "@/lib/docuseal";
import { engagementLetter } from "@/lib/engagement-letter";
import { invoicePaymentUrls } from "@/lib/integrations/invoicing";
import { deliveredReturn } from "@/lib/return-delivery";
import { clerkPhotosByEmail } from "@/lib/clerk-photos";
import { firm } from "@/lib/firm";
import { greetingAt } from "@/lib/greeting";
import { replyExpectation, summarizeHours } from "@/lib/office-hours";
import { requestThreads } from "@/lib/request-thread";
import { activityGroup, describeActivity, formatDollars, shortDateTime } from "@/lib/return-progress";
import { getStore } from "@/lib/store";
import { invoiceForGate } from "@/lib/types";

function CardHeading({ icon: Icon, title }: { icon: typeof FileTextIcon; title: string }) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="size-4 text-muted-foreground" />
      <p className="text-sm font-medium">{title}</p>
    </div>
  );
}

export async function PortalHome({ profileId, readOnly = false }: { profileId: string; readOnly?: boolean }) {
  const store = getStore();
  const profile = await store.getProfile(profileId);
  if (!profile) return null;
  await refreshProfileLetters(profile.id);
  const returns = await store.listTeamReturns(profile.id);
  const ownIds = returns.map((item) => item.id);
  const [signatures, messages, filings, authorizations, invoices, documents, catalog, officeHours] = await Promise.all([
    store.listSignatures(profile.id),
    store.listMessages(profile.id),
    store.listFilings(ownIds),
    store.listAuthorizations(ownIds),
    store.listInvoices(ownIds),
    store.listDocuments(profile.id),
    store.getFilingCatalog(),
    store.getOfficeHours(),
  ]);
  const mine = returns.filter((item) => item.profileId === profile.id);
  const open = mine
    .filter((item) => !item.archivedAt && item.stage !== "canceled")
    .sort((left, right) => right.taxYear - left.taxYear || left.id.localeCompare(right.id));
  const current = pickReturn(open);
  const letterState = await engagementLetter(mine.map((item) => item.id));
  const letter: LetterSnapshot = letterState.status;
  const returnIds = new Set(mine.map((item) => item.id));
  const sentInvoices = invoices.filter((invoice) => returnIds.has(invoice.returnId) && invoice.status === "sent");
  const paymentUrls = await invoicePaymentUrls(sentInvoices.map((invoice) => invoice.returnId));
  const poaAsked = firmRequestedPoa(messages);
  const rows = open.map((item) => {
    const name = engagementName(item, catalog);
    const taxReturn = engagementHasTaxReturn(item.services);
    const threads = requestThreads(messages.filter((message) => message.returnId === item.id));
    const scoped = documentsForReturn(item.id, documents, messages);
    const dataReady = taxReturn ? returnDataFormReady(profile, item.desk, item.taxpayerType) : Boolean(item.desk.serviceSavedAt);
    const season = taxReturn
      ? seasonFor(
          profile,
          signatures,
          scoped,
          { answered: item.desk.intakeAnswered, needs: item.desk.filingNeeds },
          catalog,
          { threads, filingTypeId: item.filingTypeId || item.taxpayerType, overrides: item.desk.documentOverrides },
          dataReady,
        )
      : serviceSeasonFor(profile, signatures, scoped, threads, Boolean(item.desk.serviceSavedAt), item.services, item.desk.documentOverrides);
    return {
      item,
      label: `${item.taxYear} ${name.label}`,
      season,
      status: returnClientStatus(season, item.stage, filings.filter((filing) => filing.returnId === item.id)),
      holdsUpload: returnHoldsUpload(season, item.stage),
    };
  });
  const actions = clientActions({
    profile,
    signatures,
    letter,
    poaAsked,
    services: clientServiceLines(open),
    files: rows.map((row) => ({
      id: row.item.id,
      label: row.label,
      threads: requestThreads(messages.filter((message) => message.returnId === row.item.id)),
      authorizations: authorizations.filter((item) => item.returnId === row.item.id),
      filings: filings.filter((filing) => filing.returnId === row.item.id),
      invoice: sentInvoices.find((invoice) => invoice.returnId === row.item.id) ?? null,
      paymentUrl: paymentUrls.get(row.item.id) ?? null,
      returnVersion: row.item.returnVersion,
      returnCopy: deliveredReturn(messages, row.item.id) !== null,
    })),
  });
  const owner = current?.owner ? await store.getProfile(current.owner) : null;
  const ownerPhoto = owner ? (await clerkPhotosByEmail([owner.email])).get(owner.email.toLowerCase()) ?? null : null;
  const authors = new Map<string, string>([[profile.id, profile.name || "You"]]);
  if (owner) authors.set(owner.id, owner.name || firm.representative);
  const visible = messages.filter((message) => message.kind !== "note");
  const missingAuthors = [...new Set(visible.map((message) => message.authorId))].filter((id) => !authors.has(id));
  const lookedUp = await Promise.all(missingAuthors.map(async (id) => [id, await store.getProfile(id)] as const));
  for (const [id, person] of lookedUp) {
    if (person) authors.set(id, person.name || person.email);
  }
  const activity: ActivityItem[] = [...visible]
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .map((message) => {
      const described = describeActivity(message);
      return {
        id: message.id,
        label: described.label,
        body: message.body,
        when: shortDateTime(message.createdAt),
        actor: authors.get(message.authorId) || "Team",
        audience: "Customer can see this",
        tone: described.tone,
        icon: described.icon,
        group: activityGroup(described.label),
      };
    });
  const primary = rows.find((row) => row.item.id === current?.id) ?? rows[0] ?? null;
  const season = primary?.season ?? seasonFor(profile, signatures, documents, emptyIntake(), catalog);
  const progress = clientProgress({
    returnStage: primary?.item.stage ?? null,
    filings: filings.filter((filing) => filing.returnId === primary?.item.id),
    season,
    invoiceStatus: invoiceForGate(invoices.filter((invoice) => invoice.returnId === primary?.item.id))?.status ?? null,
    signed: primary ? returnVersionSigned(authorizations, primary.item.id, primary.item.returnVersion) : false,
    taxReturn: primary ? engagementHasTaxReturn(primary.item.services) : true,
  });
  const first = clientFirstName(profile.name);
  const greeting = greetingAt(new Date());
  const preparerName = owner?.name || firm.representative;
  const listedActions = actions.filter((action) => !action.id.startsWith("invoice-"));
  const needsYou = listedActions.slice(0, 5);
  const moreNeeds = listedActions.length - needsYou.length;
  const paymentCount = actions.length - listedActions.length;
  const signatureCount = listedActions.filter((action) => action.id === "engagement" || action.id === "bank" || action.id.startsWith("poa") || action.id.startsWith("efile-")).length;
  const documentCount = listedActions.length - signatureCount;

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="flex min-w-0 flex-col gap-4 p-4">
        <Card className="shadow-none">
          <CardContent>
            <StageChecklist steps={progress.steps} focus={progress.focus} />
            {rows.length > 0 ? (
              <div className="mt-4 max-h-32 overflow-y-auto md:max-h-none md:overflow-x-auto md:overflow-y-visible">
                <ul className="grid gap-2 md:flex md:w-max">
                  {rows.map((row) => {
                    const due = sentInvoices.some((invoice) => invoice.returnId === row.item.id);
                    return (
                      <li key={row.item.id} className="md:shrink-0">
                        <Link href={`/portal/documents?return=${row.item.id}`} className="flex h-12 items-center justify-between gap-3 rounded-lg border px-3 hover:bg-muted md:h-14 md:w-52 md:flex-col md:items-start md:justify-center">
                          <span className="min-w-0 truncate text-sm font-medium">{row.label}</span>
                          <span className="shrink-0 truncate text-xs text-muted-foreground md:max-w-full">
                            {due ? <span className="font-medium text-amber-800 dark:text-amber-300">Payment due · </span> : null}
                            {row.status}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </CardContent>
        </Card>
        {open.flatMap((item) => {
          const delivery = deliveredReturn(messages, item.id);
          const file = delivery?.documentId ? documents.find((document) => document.id === delivery.documentId) : null;
          const versionApprovals = authorizations.filter((approval) => approval.returnId === item.id && approval.returnVersion === item.returnVersion);
          const approved = versionApprovals.length > 0 && versionApprovals.every((approval) => approval.status === "signed");
          if (!file || approved) return [];
          return [
            <FinishedReturn
              key={file.id}
              filename={file.filename}
              fileId={file.id}
              profileId={profile.id}
              returnId={item.id}
              returnVersion={item.returnVersion}
              authorizations={authorizations}
              signerNames={{ taxpayer: profile.name, spouse: profile.spouseName }}
            />,
          ];
        })}
        {sentInvoices.map((item) => {
          const taxReturn = mine.find((row) => row.id === item.returnId);
          const paymentUrl = paymentUrls.get(item.returnId) ?? null;
          const label = rows.find((row) => row.item.id === item.returnId)?.label ?? (taxReturn ? `${taxReturn.taxYear} ${taxReturn.entity}` : "Invoice");
          return (
            <PaymentDue
              key={item.id}
              amount={`$${formatDollars(item.amountCents)}`}
              title={label}
              detail={item.instructions || (paymentUrl ? "Pay on the secure invoice page. This portal does not charge a card." : "The firm emailed this invoice. Pay from that email. This portal does not charge a card.")}
              href={paymentUrl}
              readOnly={readOnly}
            />
          );
        })}
        <div className="grid grid-cols-12 gap-4">
          <Card className="relative col-span-12 overflow-hidden shadow-none xl:col-span-8 lg:min-h-48">
            <CardContent className="flex h-full flex-col justify-center gap-4 lg:pe-64">
              <div className="flex max-w-md flex-col gap-3">
                <h1 className="text-2xl font-semibold tracking-tight">{greeting}, {first}</h1>
                <p className="text-sm text-muted-foreground">
                  {open.length > 1
                    ? "Each year is its own return. The list above shows what is still moving."
                    : current
                      ? "Stay informed on this return. Here is the work still moving."
                      : "Your return stays in one place. Here is the next step."}
                </p>
                {readOnly ? (
                  <Button className="mt-2 w-fit rounded-lg" disabled>
                    View returns
                    <ArrowRightIcon />
                  </Button>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button nativeButton={false} className="w-fit rounded-lg" render={<Link href="/portal/documents" />}>
                      View returns
                      <ArrowRightIcon />
                    </Button>
                    <Button nativeButton={false} variant="outline" className="w-fit rounded-lg" render={<Link href="/portal/services" />}>
                      Add a service
                    </Button>
                  </div>
                )}
              </div>
              <Image
                src="/images/backgrounds/analytic-user.svg"
                alt=""
                width={222}
                height={182}
                unoptimized
                className="greeting-art dark:hidden"
              />
              <Image
                src="/images/backgrounds/analytic-user-dark.svg"
                alt=""
                width={222}
                height={188}
                unoptimized
                className="greeting-art hidden dark:block"
              />
            </CardContent>
          </Card>

          <Card className="col-span-12 shadow-none xl:col-span-4">
            <CardContent className="flex h-full flex-col gap-4">
              <CardHeading icon={LightbulbIcon} title="Waiting on you" />
              <div>
                <p className="text-3xl font-semibold tabular-nums">{actions.length.toLocaleString("en-US")}</p>
                <p className="mt-1 text-xs text-muted-foreground">waiting on you</p>
              </div>
              <ul className="mt-auto flex flex-col gap-3 text-sm">
                {paymentCount > 0 ? (
                  <li className="flex items-center justify-between gap-3">
                    <span className="font-medium text-amber-800 dark:text-amber-300">Payment due</span>
                    <span className="font-medium text-amber-800 tabular-nums dark:text-amber-300">{paymentCount.toLocaleString("en-US")}</span>
                  </li>
                ) : null}
                <li className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Forms and documents</span>
                  <span className="tabular-nums">{documentCount.toLocaleString("en-US")}</span>
                </li>
                <li className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Signatures</span>
                  <span className="tabular-nums">{signatureCount.toLocaleString("en-US")}</span>
                </li>
              </ul>
            </CardContent>
          </Card>

          {officeHours.saved ? (
            <Card className="col-span-12 shadow-none">
              <CardContent className="grid gap-4 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:items-start">
                <div className="grid gap-2">
                  <CardHeading icon={ClockIcon} title="When we reply" />
                  <p className="text-sm text-muted-foreground">Send a message any time. We answer it during these hours.</p>
                </div>
                <ReplyHours reply={replyExpectation(officeHours.hours)} lines={summarizeHours(officeHours.hours)} />
              </CardContent>
            </Card>
          ) : null}

          <Card className="col-span-12 shadow-none xl:col-span-8">
            <CardContent className="flex h-full flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <CardHeading icon={FileTextIcon} title="What needs you" />
                {readOnly ? (
                  <Button variant="outline" size="sm" disabled>Returns</Button>
                ) : (
                  <Button nativeButton={false} variant="outline" size="sm" render={<Link href="/portal/documents" />}>
                    Returns
                  </Button>
                )}
              </div>
              {listedActions.length === 0 ? (
                <p className="text-sm text-muted-foreground">{sentInvoices.length > 0 ? "Nothing else is waiting on you." : "Nothing is waiting on you. We will message you if that changes."}</p>
              ) : (
                <ul>
                  {needsYou.map((action) => (
                    <li key={action.id} className="border-b py-3 last:border-b-0">
                      <div className="grid items-center gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{action.title}</p>
                          <p className="truncate text-xs text-muted-foreground">{action.detail}</p>
                        </div>
                        {readOnly ? (
                          <Button size="sm" className="w-fit" disabled>{action.label}</Button>
                        ) : action.href.startsWith("https://") ? (
                          <Button nativeButton={false} size="sm" className="w-fit" render={<a href={action.href} target="_blank" rel="noreferrer" />}>
                            {action.label}
                          </Button>
                        ) : (
                          <Button nativeButton={false} size="sm" className="w-fit" render={<Link href={action.href} />}>
                            {action.label}
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {moreNeeds > 0 ? (
                readOnly ? (
                  <p className="text-sm text-muted-foreground">{moreNeeds} more</p>
                ) : (
                  <Link href="/portal/documents" className="text-sm text-muted-foreground underline">
                    {moreNeeds} more on Returns
                  </Link>
                )
              ) : null}
            </CardContent>
          </Card>

          <Card className="col-span-12 shadow-none xl:col-span-4">
            <CardContent className="flex h-full flex-col gap-5">
              <CardHeading icon={UserRoundIcon} title="Your tax professional" />
              <div className="flex items-center gap-3">
                {owner ? (
                  <PortalAvatar id={owner.id} name={owner.name} email={owner.email} avatarPath={owner.avatarPath} imageUrl={ownerPhoto} className="size-9" />
                ) : (
                  <PortalAvatar id="firm" name={firm.representative} email={firm.email} avatarPath={null} className="size-9" />
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{preparerName}</p>
                  <p className="truncate text-xs text-muted-foreground">{owner ? "Assigned to this return" : firm.name}</p>
                </div>
              </div>
              {readOnly ? (
                <Button variant="outline" className="mt-auto w-fit" disabled>
                  Message
                  <ArrowRightIcon />
                </Button>
              ) : (
                <Button nativeButton={false} variant="outline" className="mt-auto w-fit" render={<Link href="/portal/messages" />}>
                  Message
                  <ArrowRightIcon />
                </Button>
              )}
            </CardContent>
          </Card>

          <Card className="col-span-12 shadow-none">
            <CardContent className="flex flex-col gap-4">
              <CardHeading icon={FileTextIcon} title="Activity" />
              {activity.length === 0 ? (
                <LiniqoEmpty {...liniqo.notice} className="px-0 py-4" artClassName="size-24">Nothing recorded yet.</LiniqoEmpty>
              ) : (
                <ActivityTimeline items={activity} />
              )}
            </CardContent>
          </Card>

        </div>
      </div>
    </div>
  );
}
