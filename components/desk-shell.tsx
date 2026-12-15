"use client";

import { usePathname } from "next/navigation";
import {
  BookOpenIcon,
  ContactRoundIcon,
  FileSignatureIcon,
  FileTextIcon,
  FolderIcon,
  HouseIcon,
  InboxIcon,
  LayoutDashboardIcon,
  ListTodoIcon,
  MessageSquareIcon,
  SettingsIcon,
  UserRoundIcon,
} from "lucide-react";
import type { DeskAccountInfo } from "@/components/desk-account";
import { DeskRail, type DeskItem } from "@/components/desk-rail";
import type { DeskSearchItem } from "@/components/desk/desk-search";
import { DeskNotch, type NotchAction, type NotchDestination } from "@/components/portal-mobile-nav";

const staffItems: DeskItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboardIcon },
  { href: "/returns", label: "Returns/Services", icon: FileTextIcon },
  { href: "/inbox", label: "Inbox", icon: InboxIcon },
  { href: "/tasks", label: "Tasks", icon: ListTodoIcon },
  { href: "/contacts", label: "Contacts", icon: ContactRoundIcon },
  { href: "/smartdocs", label: "Smartdocs", icon: FileSignatureIcon },
  { href: "/library", label: "Library", icon: BookOpenIcon },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

const staffSearch: DeskSearchItem[] = [
  { href: "/dashboard", label: "Dashboard", group: "Desk" },
  { href: "/returns", label: "Returns/Services", group: "Desk" },
  { href: "/inbox", label: "Inbox", group: "Desk" },
  { href: "/tasks", label: "Tasks", group: "Desk" },
  { href: "/contacts", label: "Contacts", group: "Desk" },
  { href: "/smartdocs", label: "Smartdocs", group: "Desk" },
  { href: "/library", label: "Library", group: "Desk" },
  { href: "/settings/pricing", label: "Price book", group: "Settings" },
  { href: "/settings/general", label: "General", group: "Settings" },
  { href: "/settings/teammates", label: "Teammates", group: "Settings" },
  { href: "/settings/security", label: "Security", group: "Settings" },
  { href: "/settings/saved-replies", label: "Saved replies", group: "Settings" },
  { href: "/settings/email-templates", label: "Email templates", group: "Settings" },
];

const clientItems: DeskItem[] = [
  { href: "/portal", label: "Home", icon: HouseIcon },
  { href: "/portal/documents", label: "Returns/Services", icon: FileTextIcon },
  { href: "/portal/signatures", label: "Documents", icon: FolderIcon },
  { href: "/portal/messages", label: "Messages", icon: MessageSquareIcon },
  { href: "/portal/profile", label: "Profile", icon: UserRoundIcon },
];

const clientAccount: DeskItem[] = [
  { href: "/portal/profile", label: "Profile", icon: UserRoundIcon },
  { href: "/portal/settings", label: "Settings", icon: SettingsIcon },
];

const clientSearch: DeskSearchItem[] = [...clientItems, ...clientAccount].map((item) => ({ href: item.href, label: item.label, group: "Portal" }));

const portalActions: NotchAction[] = [
  { href: "/portal/documents", label: "File a return" },
  { href: "/portal/messages", label: "Message the firm" },
];

const staffActions: NotchAction[] = [{ href: "/contacts", label: "Invite a client" }];

function notchDestinations(items: DeskItem[]): NotchDestination[] {
  return items.map((item) => ({ href: item.href, label: item.label, icon: item.icon, badge: item.badge }));
}

export function DeskShell({ side, unread = 0, fullSettings = false, account, children }: { side: "staff" | "client"; unread?: number; fullSettings?: boolean; account: DeskAccountInfo; children: React.ReactNode }) {
  const pathname = usePathname();
  const portal = side === "client";
  const items = side === "staff" ? staffItems : clientItems.map((item) => (item.href === "/portal/messages" && unread > 0 ? { ...item, badge: unread } : item));
  const homeHref = side === "staff" ? "/dashboard" : "/portal";
  const search = side === "staff" ? (fullSettings ? staffSearch : staffSearch.filter((item) => item.group !== "Settings")) : clientSearch;
  const mobileItems = portal ? [...items, ...clientAccount.filter((item) => item.href !== "/portal/profile")] : items;

  return (
    <div className="desk flex h-dvh overflow-hidden bg-background">
      <DeskRail items={items} homeHref={homeHref} search={search} searchRecords={!portal} account={account} className="max-md:hidden" />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden max-md:pb-[calc(5rem+env(safe-area-inset-bottom))]">
        <div key={pathname} className="page-fade-in flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {children}
        </div>
      </div>
      <DeskNotch label={portal ? "Portal" : "Desk"} destinations={notchDestinations(mobileItems)} actions={portal ? portalActions : staffActions} search={search} searchRecords={!portal} account={account} />
    </div>
  );
}
