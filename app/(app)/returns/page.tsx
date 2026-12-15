import Image from "next/image";
import { ArrowRightIcon, BriefcaseIcon, CalendarIcon, type LucideIcon, MilestoneIcon, UserRoundIcon, UserRoundCheckIcon } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { RememberForm, RememberLink } from "@/components/remember-view";
import { BulkBar, BulkSelectAll, bulkFormId } from "@/components/returns/bulk-bar";
import { ReturnRow } from "@/components/returns/return-row";
import { RowActions } from "@/components/returns/row-actions";
import { decodeView, viewCookie } from "@/lib/view-cookie";
import { LiniqoEmpty, liniqo } from "@/components/liniqo-empty";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button-variants";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { bulkUpdateReturns, deleteStaffReturn, reopenStaffReturn, saveReturnWorkflow } from "@/lib/actions";
import { requireProfile } from "@/lib/auth";
import { clerkPhotosByEmail, shownAvatar } from "@/lib/clerk-photos";
import { staffNext } from "@/lib/next-action";
import { requestThreads } from "@/lib/request-thread";
import { isServiceWorkId, serviceWorkIds, serviceWorkItems, serviceWorkLabel, serviceWorkStateLabel, serviceWorkTone } from "@/lib/return-desk";
import { engagementHasTaxReturn, engagementLabel, isStage, shownStage, stageIndex, stages, type Stage, type TeamReturn, type WaitingOn } from "@/lib/return-workflow";
import { stageTone, type StatusTone } from "@/lib/status-tone";
import { getStore } from "@/lib/store";
import { isActiveStaff } from "@/lib/teammates";
import { taxpayerTypeLabel, type Message, type TaxpayerType } from "@/lib/types";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const selectStyle = "h-11 appearance-none rounded-md bg-muted px-2.5 text-base font-medium text-foreground outline-none lg:h-8 lg:text-xs";
const pageSize = 10;

function groupBy<T>(rows: T[], key: (row: T) => string | null | undefined): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const id = key(row);
    if (!id) continue;
    const group = groups.get(id);
    if (group) group.push(row);
    else groups.set(id, [row]);
  }
  return groups;
}
const sheetCell = "border-r border-foreground/10 px-3 py-2.5 text-left align-middle whitespace-nowrap last:border-r-0";
const sheetHead = `${sheetCell} font-medium`;

function waitingFilter(value: string | undefined): Exclude<WaitingOn, null> | undefined {
  if (value === "staff" || value === "client") return value;
  return undefined;
}

function waitingLabel(waiting: Exclude<WaitingOn, null>) {
  switch (waiting) {
    case "staff":
      return "On you";
    case "client":
      return "On the client";
    default: {
      const exhaustive: never = waiting;
      return exhaustive;
    }
  }
}

function waitingTone(waiting: Exclude<WaitingOn, null>) {
  switch (waiting) {
    case "staff":
      return "attention" as const;
    case "client":
      return "warning" as const;
    default: {
      const exhaustive: never = waiting;
      return exhaustive;
    }
  }
}

const boardSorts = ["due", "due-desc", "year", "year-asc", "client", "client-desc", "service", "return", "stage", "preparer", "moved"] as const;
type BoardSort = (typeof boardSorts)[number];
type WorkKind = "return" | "service";

function isBoardSort(value: string): value is BoardSort {
  return boardSorts.some((item) => item === value);
}

function isWorkKind(value: string): value is WorkKind {
  switch (value) {
    case "return":
    case "service":
      return true;
    default:
      return false;
  }
}

type ReturnsView = { q?: string; owner?: string; stage?: string; requests?: string; waiting?: string; service?: string; sort?: BoardSort; kind?: WorkKind; year?: string };

function savedReturns(raw: string | null): ReturnsView {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const item = parsed as Record<string, unknown>;
    const view: ReturnsView = {};
    if (typeof item.q === "string" && item.q) view.q = item.q;
    if (item.owner === "mine" || item.owner === "unassigned") view.owner = item.owner;
    if (typeof item.stage === "string" && isStage(item.stage)) view.stage = item.stage;
    if (item.requests === "review" || item.requests === "waiting") view.requests = item.requests;
    if (item.waiting === "staff" || item.waiting === "client") view.waiting = item.waiting;
    if (typeof item.service === "string" && isServiceWorkId(item.service)) view.service = item.service;
    if (typeof item.sort === "string" && isBoardSort(item.sort)) view.sort = item.sort;
    if (typeof item.kind === "string" && isWorkKind(item.kind)) view.kind = item.kind;
    if (typeof item.year === "string" && /^\d{4}$/.test(item.year)) view.year = item.year;
    return view;
  } catch {
    return {};
  }
}

function boardHref(current: ReturnsView, patch: { q?: string | null; owner?: string | null; stage?: string | null; requests?: string | null; waiting?: string | null }) {
  const next: ReturnsView = { ...current };
  const writable = next as Record<string, string | undefined>;
  for (const [key, value] of Object.entries(patch)) {
    if (value) writable[key] = value;
    else delete next[key as keyof ReturnsView];
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(next)) {
    if (value) params.set(key, value);
  }
  const search = params.toString();
  return { href: search ? `/returns?${search}` : "/returns", saved: JSON.stringify(next) };
}

function pageHref(current: ReturnsView, page: number) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(current)) {
    if (value) params.set(key, value);
  }
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/returns?${search}` : "/returns";
}

function pageNumber(value: string | undefined, pageCount: number) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return 1;
  return Math.min(parsed, pageCount);
}

function todayStamp() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function initials(name: string) {
  const letters = name
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return letters || "?";
}

function sameParty(entity: string, name: string) {
  const tokens = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .sort()
      .join(" ");
  return tokens(entity) === tokens(name);
}

function serviceSortLabel(item: TeamReturn): string {
  const work = serviceWorkItems(item.services, item.desk.serviceChoices, item.desk.serviceWork);
  if (work.length > 0) return work.map((row) => serviceWorkLabel(row.id)).join(", ");
  return engagementHasTaxReturn(item.services) ? "Tax return" : "Service";
}

function returnSortLabel(item: TeamReturn): string {
  if (!engagementHasTaxReturn(item.services)) return engagementLabel(item.services);
  return taxpayerTypeLabel(item.taxpayerType);
}

type BoardRow = {
  item: TeamReturn;
  stage: Stage;
  clientName: string;
  next: { urgency: number };
};

function compareText(left: string, right: string, descending = false): number {
  const order = left.localeCompare(right, "en");
  return descending ? -order : order;
}

function compareDue(left: string | null, right: string | null, descending: boolean): number {
  if (!left && !right) return 0;
  if (!left) return 1;
  if (!right) return -1;
  return descending ? right.localeCompare(left) : left.localeCompare(right);
}

function compareBoard(
  left: BoardRow,
  right: BoardRow,
  sort: BoardSort | undefined,
  preparerName: (id: string | null) => string,
): number {
  const tie = compareText(left.clientName, right.clientName) || left.item.id.localeCompare(right.item.id);
  switch (sort) {
    case undefined:
      return left.next.urgency - right.next.urgency || compareDue(left.item.due, right.item.due, false) || tie;
    case "due":
      return compareDue(left.item.due, right.item.due, false) || tie;
    case "due-desc":
      return compareDue(left.item.due, right.item.due, true) || tie;
    case "year":
      return right.item.taxYear - left.item.taxYear || tie;
    case "year-asc":
      return left.item.taxYear - right.item.taxYear || tie;
    case "client":
      return compareText(left.clientName, right.clientName) || left.item.id.localeCompare(right.item.id);
    case "client-desc":
      return compareText(left.clientName, right.clientName, true) || left.item.id.localeCompare(right.item.id);
    case "service":
      return compareText(serviceSortLabel(left.item), serviceSortLabel(right.item)) || tie;
    case "return":
      return compareText(returnSortLabel(left.item), returnSortLabel(right.item)) || right.item.taxYear - left.item.taxYear || tie;
    case "stage":
      return stageIndex(left.stage) - stageIndex(right.stage) || tie;
    case "preparer":
      return compareText(preparerName(left.item.owner) || "zzzz", preparerName(right.item.owner) || "zzzz") || tie;
    case "moved": {
      const leftMoved = left.item.stageEnteredAt || "";
      const rightMoved = right.item.stageEnteredAt || "";
      if (!leftMoved && !rightMoved) return tie;
      if (!leftMoved) return 1;
      if (!rightMoved) return -1;
      return rightMoved.localeCompare(leftMoved) || tie;
    }
    default: {
      const exhaustive: never = sort;
      return exhaustive;
    }
  }
}

function returnTone(type: TaxpayerType): StatusTone {
  switch (type) {
    case "individual":
      return "info";
    case "business":
      return "accent";
    case "nonprofit":
      return "success";
    default: {
      const exhaustive: never = type;
      return exhaustive;
    }
  }
}

function dueLabel(due: string | null) {
  if (!due) return "No due date";
  const date = new Date(`${due}T00:00:00`);
  if (Number.isNaN(date.getTime())) return `Due ${due}`;
  return `Due ${date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
}

export default async function ReturnsPage({ searchParams }: {
  searchParams: Promise<{ owner?: string; stage?: string; requests?: string; waiting?: string; service?: string; sort?: string; kind?: string; year?: string; q?: string; page?: string; conflict?: string }>;
}) {
  const staff = await requireProfile("staff");
  const query = await searchParams;
  const named = ["q", "owner", "stage", "requests", "waiting", "service", "sort", "kind", "year"] as const;
  const explicit = named.some((key) => query[key] !== undefined);
  const saved = explicit ? {} : savedReturns(decodeView((await cookies()).get(viewCookie.returns)?.value));
  const view = {
    q: query.q ?? saved.q,
    owner: query.owner ?? saved.owner,
    stage: query.stage ?? saved.stage,
    requests: query.requests ?? saved.requests,
    waiting: query.waiting ?? saved.waiting,
    service: query.service ?? saved.service,
    sort: (query.sort && isBoardSort(query.sort) ? query.sort : undefined) ?? saved.sort,
    kind: (query.kind && isWorkKind(query.kind) ? query.kind : undefined) ?? saved.kind,
    year: (query.year && /^\d{4}$/.test(query.year) ? query.year : undefined) ?? saved.year,
  };
  const waiting = waitingFilter(view.waiting);
  const serviceFilter = view.service && isServiceWorkId(view.service) ? view.service : undefined;
  const today = todayStamp();
  const store = getStore();
  const [returns, profiles, requestRows, filings, authorizations, tags] = await Promise.all([
    store.listTeamReturns(), store.listProfiles(), store.listRequestStates(), store.listFilings(), store.listAuthorizations(), store.listTags(),
  ]);
  const people = new Map(profiles.map((person) => [person.id, person]));
  const teammates = profiles.filter((person) => isActiveStaff(person)).map((person) => ({ id: person.id, name: person.name || person.email }));
  const nameOf = (id: string | null | undefined) => {
    if (!id) return "";
    const person = people.get(id);
    return person?.name || person?.email || "";
  };
  const messages = requestRows.filter((row): row is typeof row & { requestState: NonNullable<typeof row.requestState> } => Boolean(row.requestState));
  const requestsByReturn = groupBy(messages, (row) => row.returnId);
  const filingsByReturn = groupBy(filings, (row) => row.returnId);
  const approvalsByReturn = groupBy(authorizations, (row) => row.returnId);
  const rows = returns.filter((item) => {
    const clientName = nameOf(item.profileId);
    if (view.q && ![item.entity, String(item.taxYear), clientName, people.get(item.profileId)?.email].join(" ").toLowerCase().includes(view.q.trim().toLowerCase())) return false;
    if (view.year && String(item.taxYear) !== view.year) return false;
    if (view.kind === "return" && !engagementHasTaxReturn(item.services)) return false;
    if (view.kind === "service" && engagementHasTaxReturn(item.services)) return false;
    const stage = shownStage(item);
    const work = serviceWorkItems(item.services, item.desk.serviceChoices, item.desk.serviceWork);
    if (serviceFilter && !work.some((row) => row.id === serviceFilter && row.state !== "done")) return false;
    if (view.stage) return stage === view.stage;
    if (serviceFilter || view.kind === "service") return stage !== "canceled";
    return stage !== "renewal";
  }).map((item) => {
    const clientName = nameOf(item.profileId) || "Unnamed customer";
    const stage = shownStage(item);
    const threads = requestThreads((requestsByReturn.get(item.id) ?? []) as Message[]);
    const next = staffNext({
      name: clientName,
      due: item.due,
      stage,
      threads,
      filings: filingsByReturn.get(item.id) ?? [],
      authorizations: approvalsByReturn.get(item.id) ?? [],
      returnVersion: item.returnVersion,
    });
    return { item, stage, next, threads, clientName };
  }).filter(({ threads }) => {
    if (view.requests === "review") return threads.some((thread) => thread.latest.requestState === "responded" || thread.latest.requestState === "unavailable");
    if (view.requests === "waiting") return threads.some((thread) => thread.latest.requestState === "open" || thread.latest.requestState === "replacement");
    return true;
  });
  const onStaff = rows.filter((row) => row.stage !== "canceled" && row.item.waitingOn === "staff").length;
  const onClient = rows.filter((row) => row.stage !== "canceled" && row.item.waitingOn === "client").length;
  const unassigned = rows.filter((row) => !row.item.owner).length;
  const visible = rows.filter((row) => {
    if (view.owner === "mine" && row.item.owner !== staff.id) return false;
    if (view.owner === "unassigned" && row.item.owner) return false;
    if (waiting && (row.stage === "canceled" || row.item.waitingOn !== waiting)) return false;
    return true;
  }).sort((left, right) => compareBoard(left, right, view.sort, (id) => nameOf(id)));
  const years = [...new Set(returns.map((item) => item.taxYear))].sort((left, right) => right - left);
  const filters = { q: view.q, owner: view.owner, stage: view.stage, requests: view.requests, waiting, service: view.service, sort: view.sort, kind: view.kind, year: view.year };
  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
  const page = pageNumber(query.page, pageCount);
  const paged = visible.slice((page - 1) * pageSize, page * pageSize);
  const photos = await clerkPhotosByEmail(paged.map(({ item }) => people.get(item.profileId)?.email ?? ""));

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="flex flex-col gap-4 p-4">
        <h1 className="text-2xl font-semibold tracking-tight">Returns/Services</h1>
        {query.conflict ? (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            This return changed before you saved. Open it and apply the change again.
          </p>
        ) : null}
        <div className="grid grid-cols-12 gap-4">
          <QueueCard
            {...boardHref(filters, { waiting: waiting === "staff" ? null : "staff" })}
            label="On you"
            count={onStaff}
            hint="The firm owes the next step"
            active={waiting === "staff"}
            art="/images/illustrations/on-you.png"
          />
          <QueueCard
            {...boardHref(filters, { waiting: waiting === "client" ? null : "client" })}
            label="On the client"
            count={onClient}
            hint="Waiting for something from them"
            active={waiting === "client"}
            art="/images/illustrations/on-the-client.png"
          />
          <QueueCard
            {...boardHref(filters, { owner: view.owner === "unassigned" ? null : "unassigned" })}
            label="Unassigned"
            count={unassigned}
            hint="No preparer yet"
            active={view.owner === "unassigned"}
            art="/images/illustrations/unassigned.png"
          />
        </div>
        <Card>
          <CardContent className="flex flex-col gap-4">
            <RememberForm view={viewCookie.returns} keys={["q", "owner", "stage", "requests", "waiting", "service", "sort", "kind", "year"]} className="flex flex-wrap items-end gap-3">
              {waiting ? <input type="hidden" name="waiting" value={waiting} /> : null}
              <label className="grid gap-1 text-xs text-muted-foreground">
                Find a customer
                <Input name="q" defaultValue={view.q} placeholder="Name, email, or year" className="w-56" />
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                Preparer
                <select className={selectStyle} name="owner" defaultValue={view.owner ?? ""}>
                  <option value="">Anyone</option>
                  <option value="mine">Assigned to me</option>
                  <option value="unassigned">Unassigned</option>
                </select>
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                Stage
                <select className={selectStyle} name="stage" defaultValue={view.stage ?? ""}>
                  <option value="">Open returns</option>
                  {Object.entries(stages).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                Service
                <select className={selectStyle} name="service" defaultValue={view.service ?? ""}>
                  <option value="">Any service</option>
                  {serviceWorkIds.map((id) => (
                    <option key={id} value={id}>{serviceWorkLabel(id)}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                Year
                <select className={selectStyle} name="year" defaultValue={view.year ?? ""}>
                  <option value="">Any year</option>
                  {years.map((year) => <option key={year} value={year}>{year}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                Show
                <select className={selectStyle} name="kind" defaultValue={view.kind ?? ""}>
                  <option value="">Returns and services</option>
                  <option value="return">Tax returns</option>
                  <option value="service">Services only</option>
                </select>
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                Sort
                <select className={selectStyle} name="sort" defaultValue={view.sort ?? ""}>
                  <option value="">Needs attention</option>
                  <option value="due">Due date, soonest</option>
                  <option value="due-desc">Due date, latest</option>
                  <option value="year">Year, newest</option>
                  <option value="year-asc">Year, oldest</option>
                  <option value="client">Client, A to Z</option>
                  <option value="client-desc">Client, Z to A</option>
                  <option value="service">Service</option>
                  <option value="return">Return type</option>
                  <option value="stage">Stage</option>
                  <option value="preparer">Preparer</option>
                  <option value="moved">Recently moved</option>
                </select>
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                Documents
                <select className={selectStyle} name="requests" defaultValue={view.requests ?? ""}>
                  <option value="">Any documents</option>
                  <option value="review">Ready for the firm to review</option>
                  <option value="waiting">Still with the customer</option>
                </select>
              </label>
            </RememberForm>
            {visible.length === 0 ? (
              <LiniqoEmpty {...liniqo.taxDesk}>
                Nothing in this view. A file is opened from the customer’s <Link href="/contacts">contact</Link>.
              </LiniqoEmpty>
            ) : (
              <>
              <BulkBar action={bulkUpdateReturns} teammates={teammates} tags={tags.map((tag) => ({ id: tag.id, name: tag.name }))} />
              <div className="overflow-x-auto border-y border-foreground/10">
              <table className="w-max min-w-full border-collapse">
                <thead>
                  <tr className="border-b border-foreground/10 text-xs font-medium text-muted-foreground">
                    <th className={cn(sheetHead, "w-10")}><BulkSelectAll /></th>
                    <th className={sheetHead}>
                      <SortHeading icon={UserRoundIcon} label="Client" sort={view.sort === "client" ? "client-desc" : "client"} active={view.sort === "client" || view.sort === "client-desc"} filters={filters} />
                    </th>
                    <th className={sheetHead}>
                      <SortHeading icon={BriefcaseIcon} label="Service" sort={view.sort === "service" ? undefined : "service"} active={view.sort === "service"} filters={filters} />
                    </th>
                    <th className={sheetHead}>
                      <SortHeading icon={MilestoneIcon} label="Stage" sort={view.sort === "stage" ? undefined : "stage"} active={view.sort === "stage"} filters={filters} />
                    </th>
                    <th className={sheetHead}>
                      <SortHeading icon={ArrowRightIcon} label="Next" sort={undefined} active={!view.sort} filters={filters} />
                    </th>
                    <th className={sheetHead}>
                      <SortHeading icon={CalendarIcon} label="Due" sort={view.sort === "due" ? "due-desc" : "due"} active={view.sort === "due" || view.sort === "due-desc"} filters={filters} />
                    </th>
                    <th className={sheetHead}>
                      <SortHeading icon={UserRoundCheckIcon} label="Preparer" sort={view.sort === "preparer" ? undefined : "preparer"} active={view.sort === "preparer"} filters={filters} />
                    </th>
                    <th className={sheetHead}><span className="sr-only">Open</span></th>
                  </tr>
                </thead>
                <tbody>
                {paged.map(({ item, stage, next, clientName }) => {
                  const email = people.get(item.profileId)?.email;
                  const filedAs = sameParty(item.entity, clientName) ? null : item.entity;
                  const work = serviceWorkItems(item.services, item.desk.serviceChoices, item.desk.serviceWork);
                  const hasReturn = engagementHasTaxReturn(item.services);
                  const owner = nameOf(item.owner) || "Unassigned";
                  const meta = [String(item.taxYear), filedAs, email].filter((part) => part).join(" · ");
                  const overdue = stage !== "canceled" && Boolean(item.due && item.due < today);
                  const person = people.get(item.profileId);
                  const photo = shownAvatar(item.profileId, person?.avatarPath, person?.email, photos);
                  const href = `/returns/${item.profileId}/${item.id}`;
                  return (
                    <ReturnRow key={item.id} href={href} className="cursor-pointer border-b border-foreground/10 outline-none last:border-b-0 hover:bg-muted/40 focus-visible:bg-muted/40">
                      <td className={cn(sheetCell, "w-10")}>
                        <input type="checkbox" form={bulkFormId} name="returnId" value={item.id} aria-label={`Select ${clientName} ${item.taxYear}`} className="size-4 accent-primary" />
                      </td>
                      <td className={sheetCell}>
                        <div className="flex items-center gap-3">
                          <Avatar className="size-8 shrink-0">
                            {photo ? <AvatarImage src={photo} alt="" /> : null}
                            <AvatarFallback className="text-xs">{initials(clientName)}</AvatarFallback>
                          </Avatar>
                          <div>
                            <Link href={href} className="block text-sm font-medium whitespace-nowrap hover:underline">
                              {clientName}
                            </Link>
                            {meta ? <p className="text-xs whitespace-nowrap text-muted-foreground">{meta}</p> : null}
                          </div>
                        </div>
                      </td>
                      <td className={sheetCell}>
                        <div className="flex items-center gap-1.5">
                          {hasReturn ? <Badge variant={returnTone(item.taxpayerType)}>{taxpayerTypeLabel(item.taxpayerType)} return</Badge> : null}
                          {work.map((row) => (
                            <Badge key={row.id} variant={serviceWorkTone(row.state)}>{serviceWorkLabel(row.id)} · {serviceWorkStateLabel(row.state)}</Badge>
                          ))}
                        </div>
                      </td>
                      <td className={sheetCell}>
                        <div className="flex items-center gap-1.5">
                          <Badge variant={stageTone(stage)}>{stages[stage]}</Badge>
                          {stage !== "canceled" && item.waitingOn ? <Badge variant={waitingTone(item.waitingOn)}>{waitingLabel(item.waitingOn)}</Badge> : null}
                        </div>
                      </td>
                      <td className={sheetCell}>
                        <p className="text-sm whitespace-nowrap">
                          {next.headline}
                          {next.detail ? <span className="text-muted-foreground"> · {next.detail}</span> : null}
                        </p>
                      </td>
                      <td className={cn(sheetCell, overdue ? "font-medium text-red-600" : "text-muted-foreground")}>{dueLabel(item.due)}</td>
                      <td className={cn(sheetCell, item.owner ? "text-foreground" : "text-muted-foreground")}>{owner}</td>
                      <td className={sheetCell}>
                        <RowActions
                          href={href}
                          assignAction={saveReturnWorkflow.bind(null, item.id, item.revision)}
                          closeAction={deleteStaffReturn.bind(null, item.id, item.revision)}
                          reopenAction={reopenStaffReturn.bind(null, item.id, item.revision)}
                          teammates={teammates}
                          owner={item.owner ?? ""}
                          due={item.due ?? ""}
                          nextAction={item.nextAction}
                          closed={stage === "canceled"}
                        />
                      </td>
                    </ReturnRow>
                  );
                })}
                </tbody>
              </table>
              </div>
              {pageCount > 1 ? (
                <nav className="flex items-center justify-between gap-3" aria-label="Pages">
                  {page > 1 ? (
                    <Link href={pageHref(filters, page - 1)} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>Previous</Link>
                  ) : (
                    <span className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none opacity-40")}>Previous</span>
                  )}
                  <p className="text-sm text-muted-foreground">Page {page} of {pageCount}</p>
                  {page < pageCount ? (
                    <Link href={pageHref(filters, page + 1)} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>Next</Link>
                  ) : (
                    <span className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none opacity-40")}>Next</span>
                  )}
                </nav>
              ) : null}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function SortHeading({ icon: Icon, label, sort, active, filters, className }: { icon: LucideIcon; label: string; sort: BoardSort | undefined; active: boolean; filters: ReturnsView; className?: string }) {
  const next = boardHref({ ...filters, sort }, {});
  return (
    <RememberLink href={next.href} view={viewCookie.returns} value={next.saved} className={cn("inline-flex w-fit items-center gap-1.5 hover:text-foreground", active && "font-medium text-foreground", className)}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {label}
    </RememberLink>
  );
}

function QueueCard({ href, saved, label, count, hint, active, art }: {
  href: string;
  saved: string;
  label: string;
  count: number;
  hint: string;
  active: boolean;
  art: string;
}) {
  return (
    <RememberLink
      href={href}
      view={viewCookie.returns}
      value={saved}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative col-span-12 flex min-h-36 flex-col gap-1 overflow-hidden rounded-xl bg-card px-4 py-3 pe-28 ring-1 ring-foreground/10 sm:min-h-40 sm:pe-32 lg:col-span-4 lg:min-h-44 lg:pe-44",
        active && "ring-2 ring-foreground/40",
      )}
    >
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-2xl font-semibold tabular-nums">{count.toLocaleString("en-US")}</span>
      <span className="text-xs text-muted-foreground">{active ? "Showing these returns" : hint}</span>
      <Image
        src={art}
        alt=""
        width={1024}
        height={768}
        className="pointer-events-none absolute bottom-0 end-0 h-20 w-auto sm:h-24 lg:h-40"
      />
    </RememberLink>
  );
}
