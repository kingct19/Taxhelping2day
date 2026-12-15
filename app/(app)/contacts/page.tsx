import { cookies } from "next/headers";
import { RememberLink } from "@/components/remember-view";
import { decodeView, viewCookie } from "@/lib/view-cookie";
import { canImportClients } from "@/lib/access";
import { requireProfile } from "@/lib/auth";
import { ContactsDirectory, type ContactRow } from "@/components/contacts/contacts-directory";
import { buttonVariants } from "@/components/ui/button-variants";
import { inviteDescription } from "@/lib/sign-in-methods";
import { getStore } from "@/lib/store";
import { clerkPhotosByEmail, shownAvatar } from "@/lib/clerk-photos";
import { filingTypesOf, taxpayerTypeLabel, taxpayerTypes, type Profile, type TaxpayerType } from "@/lib/types";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

function inSegment(client: Profile, item: Segment): boolean {
  switch (item) {
    case "archived":
      return Boolean(client.archivedAt);
    case "all":
      return !client.archivedAt;
    case "individual":
    case "business":
    case "nonprofit":
      return !client.archivedAt && filingTypesOf(client).includes(item);
    default: {
      const exhaustive: never = item;
      return exhaustive;
    }
  }
}

function countSegment(rows: Profile[], item: Segment) {
  return rows.filter((client) => inSegment(client, item)).length;
}

type Segment = "all" | TaxpayerType | "archived";

function isSegment(value: string): value is Segment {
  return value === "all" || value === "archived" || taxpayerTypes.some((type) => type === value);
}

function segmentLabel(segment: Segment) {
  switch (segment) {
    case "all":
      return "All contacts";
    case "archived":
      return "Archived";
    case "individual":
    case "business":
    case "nonprofit":
      return taxpayerTypeLabel(segment);
    default: {
      const exhaustive: never = segment;
      return exhaustive;
    }
  }
}

const segments: Segment[] = ["all", ...taxpayerTypes, "archived"];

function addedOn(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default async function ContactsPage({ searchParams }: { searchParams: Promise<{ segment?: string }> }) {
  const viewer = await requireProfile("staff");
  const { segment: segmentQuery } = await searchParams;
  const saved = decodeView((await cookies()).get(viewCookie.contacts)?.value);
  const segment = segmentQuery && isSegment(segmentQuery) ? segmentQuery : saved && isSegment(saved) ? saved : "all";
  const store = getStore();
  const [profiles, catalog, methods] = await Promise.all([store.listProfiles(), store.getFilingCatalog(), store.getSignInMethods()]);
  const rows = profiles.filter((profile) => profile.role === "client");
  const visible = rows.filter((client) => inSegment(client, segment));
  const photos = await clerkPhotosByEmail(visible.map((client) => client.email));
  const listed: ContactRow[] = visible.map((client) => ({
    id: client.id,
    name: client.name,
    email: client.email,
    phone: client.phone,
    city: client.city,
    state: client.state,
    spouseName: client.spouseName,
    taxpayerType: client.taxpayerType,
    filingTypes: filingTypesOf(client),
    photo: shownAvatar(client.id, client.avatarPath, client.email, photos),
    added: addedOn(client.createdAt),
  }));

  return (
    <div className="flex h-full min-h-0 min-w-0">
      <aside className="hidden w-60 shrink-0 flex-col border-r bg-sidebar md:flex">
        <div className="flex h-14 shrink-0 items-center border-b px-4">
          <h1 className="text-base font-semibold">Contacts</h1>
        </div>
        <nav className="flex flex-col gap-0.5 p-2">
          {segments.map((item) => {
            const active = item === segment;
            return (
              <RememberLink
                key={item}
                view={viewCookie.contacts}
                value={item}
                href={item === "all" ? "/contacts" : `/contacts?segment=${item}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  buttonVariants({ variant: active ? "secondary" : "ghost", size: "lg" }),
                  "h-9 justify-start gap-2 border-0 font-normal",
                )}
              >
                <span className="flex-1 truncate text-left">{segmentLabel(item)}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{countSegment(rows, item)}</span>
              </RememberLink>
            );
          })}
        </nav>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <nav aria-label="Contact segments" className="flex gap-2 overflow-x-auto border-b p-3 md:hidden">
          {segments.map((item) => {
            const active = item === segment;
            return (
              <RememberLink
                key={item}
                view={viewCookie.contacts}
                value={item}
                href={item === "all" ? "/contacts" : `/contacts?segment=${item}`}
                aria-current={active ? "page" : undefined}
                className={cn(buttonVariants({ variant: active ? "secondary" : "ghost", size: "lg" }), "h-11 shrink-0")}
              >
                {segmentLabel(item)}
                <span className="text-xs text-muted-foreground tabular-nums">{countSegment(rows, item)}</span>
              </RememberLink>
            );
          })}
        </nav>
        <ContactsDirectory title={segmentLabel(segment)} clients={listed} typeLabels={Object.fromEntries(catalog.types.map((type) => [type.id, type.label]))} inviteDescription={inviteDescription("client", methods)} canImport={canImportClients(viewer)} />
      </div>
    </div>
  );
}
