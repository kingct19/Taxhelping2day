import { Children, type ReactNode } from "react";
import { GoogleDriveLogo } from "@/components/logos/google-drive";
import { MondayLogo } from "@/components/logos/monday";
import { QuickBooksLogo } from "@/components/logos/quickbooks";
import { ResendLogo } from "@/components/logos/resend";
import { disconnectIntegration, saveGoogleBackupFolder, saveMondayBoard, saveMondayColumns, saveQuickBooksServiceItem, saveResend } from "@/lib/integration-actions";
import { formatFrom } from "@/lib/integrations/resend";
import type { IntegrationDesk } from "@/lib/integrations/desk";
import { mondayFields, type MondayField } from "@/lib/integrations/rules";
import { Button } from "@/components/ui/button";

const selectClass = "h-9 w-full rounded-lg border border-[#e4e1db] bg-white px-2.5 text-sm dark:border-input dark:bg-background";
const connectClass = "inline-flex h-9 items-center justify-center rounded-lg bg-[#5f6652] px-3.5 text-sm font-medium text-white transition-colors hover:bg-[#545b48]";
const quickBooksConnectClass = "inline-flex h-9 items-center justify-center rounded-lg bg-blue-600 px-3.5 text-sm font-medium text-white transition-colors hover:bg-blue-700";
const googleConnectClass = "inline-flex h-9 items-center justify-center rounded-lg bg-[#1a73e8] px-3.5 text-sm font-medium text-white transition-colors hover:bg-[#1765cc]";
const quietClass = "inline-flex h-9 items-center justify-center rounded-lg border border-[#e4e1db] bg-white px-3.5 text-sm font-medium text-[#44403c] transition-colors hover:bg-[#fafaf8] dark:border-border dark:bg-card dark:text-foreground dark:hover:bg-muted";

const fieldLabel: Record<MondayField, string> = {
  name: "Client name",
  preparer: "Preparer",
  finalStatus: "Final status",
  infoNeeded: "Info needed",
  agi: "AGI",
  federal: "Federal amount",
};

export function IntegrationsDesk({ desk }: { desk: IntegrationDesk }) {
  return (
    <div className="grid gap-3">
      {desk.notice ? <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{desk.notice}</p> : null}
      <IntegrationCard
        icon={<GoogleDriveLogo title="" className="size-6" />}
        title="Google Drive"
        description="File identity documents and tax-year uploads into a client folder in the firm’s Drive."
        detail={statusLine(desk.google.configured, desk.google.connected, desk.google.label, "Add the Google client id and secret, then connect.")}
        action={connectAction({
          owner: desk.owner,
          configured: desk.google.configured,
          connected: desk.google.connected,
          href: "/api/integrations/google/start",
          label: "Connect Google",
          provider: "google",
          buttonClass: googleConnectClass,
        })}
      >
        {desk.owner && desk.google.connected ? (
          <form action={saveGoogleBackupFolder} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <label className="grid gap-1 text-sm">
              Backup folder id
              <input className={selectClass} name="backupFolderId" defaultValue={desk.google.backupFolderId} placeholder="Drive folder that receives the nightly copy" />
            </label>
            <Button type="submit" size="sm">Save backup folder</Button>
          </form>
        ) : null}
      </IntegrationCard>
      <IntegrationCard
        icon={<MondayLogo title="" className="size-6" />}
        title="Monday"
        description="Send the client name, preparer, status, and return figures to the Sign-Up board."
        detail={desk.monday.error ?? statusLine(desk.monday.configured, desk.monday.connected, desk.monday.label, "Add the Monday client id and secret, then connect.")}
        action={connectAction({
          owner: desk.owner,
          configured: desk.monday.configured,
          connected: desk.monday.connected,
          href: "/api/integrations/monday/start",
          label: "Connect Monday",
          provider: "monday",
        })}
      >
        {desk.owner && desk.monday.connected && !desk.monday.boardId ? (
          <form action={saveMondayBoard} className="grid gap-2">
            <label className="grid gap-1 text-sm">
              Sign-Up board
              <select className={selectClass} name="boardId" required defaultValue="">
                <option value="" disabled>Choose a board</option>
                {desk.monday.boards.map((board) => <option key={board.id} value={board.id}>{board.name}</option>)}
              </select>
            </label>
            <Button type="submit" size="sm" className="w-fit">Save board</Button>
          </form>
        ) : null}
        {desk.monday.connected && desk.monday.boardId ? <p className="text-sm">Board: {desk.monday.boardName}</p> : null}
        {desk.owner && desk.monday.connected && desk.monday.boardId ? (
          <form action={saveMondayColumns} className="grid gap-2">
            {mondayFields.map((field) => (
              <label key={field} className="grid gap-1 text-sm">
                {fieldLabel[field]}
                <select className={selectClass} name={field} defaultValue={desk.monday.mapping[field] ?? ""}>
                  <option value="">Don’t send</option>
                  {desk.monday.columns.map((column) => <option key={column.id} value={column.id}>{column.title}</option>)}
                </select>
              </label>
            ))}
            <Button type="submit" size="sm" className="w-fit">Save columns</Button>
          </form>
        ) : null}
      </IntegrationCard>
      <IntegrationCard
        icon={<QuickBooksLogo title="" className="size-6" />}
        title="QuickBooks"
        description="Draft the invoice in QuickBooks, then email it to the client after an owner approves."
        detail={desk.quickbooks.error ?? booksDetail(desk)}
        action={connectAction({
          owner: desk.owner,
          configured: desk.quickbooks.configured,
          connected: desk.quickbooks.connected,
          href: "/api/integrations/quickbooks/start",
          label: "Connect QuickBooks",
          provider: "quickbooks",
          buttonClass: quickBooksConnectClass,
        })}
      >
        {desk.quickbooks.connected && desk.quickbooks.itemName ? <p className="text-sm">Service item: {desk.quickbooks.itemName}</p> : null}
        {desk.owner && desk.quickbooks.connected && !desk.quickbooks.itemId ? (
          <form action={saveQuickBooksServiceItem} className="grid gap-2">
            <label className="grid gap-1 text-sm">
              Service item
              <select className={selectClass} name="itemId" required defaultValue="">
                <option value="" disabled>Choose an item</option>
                {desk.quickbooks.items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <Button type="submit" size="sm" className="w-fit">Save item</Button>
          </form>
        ) : null}
      </IntegrationCard>
      <IntegrationCard
        icon={<ResendLogo title="" className="size-6" />}
        title="Email"
        description="Sign in to Resend. Mail goes out from that account."
        detail={resendDetail(desk)}
        action={connectAction({
          owner: desk.owner,
          configured: desk.resend.configured,
          connected: desk.resend.connected,
          href: "/api/integrations/resend/start",
          label: "Connect Resend",
          provider: "resend",
        })}
      >
        {domainWarning(desk) ? <p className="text-sm text-rose-800 dark:text-rose-200">{domainWarning(desk)}</p> : null}
        {desk.owner && desk.resend.connected ? (
          <form action={saveResend} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
            <label className="grid gap-1 text-sm">
              From name
              <input className={selectClass} name="fromName" defaultValue={desk.resend.fromName} placeholder="TaxHelping2Day" />
            </label>
            <label className="grid gap-1 text-sm">
              From email
              <input className={selectClass} name="fromEmail" type="email" required defaultValue={desk.resend.fromEmail} placeholder="hello@taxhelping2day.com" />
            </label>
            <Button type="submit" size="sm">Save</Button>
          </form>
        ) : null}
      </IntegrationCard>
      {desk.failures.length > 0 ? (
        <section className="rounded-2xl border border-[#eceae4] bg-white px-4 py-4 dark:border-border dark:bg-card">
          <h2 className="text-[15px] font-semibold">Recent failures</h2>
          <p className="mt-1 text-sm leading-5 text-[#78716c] dark:text-muted-foreground">A failed send stays on the return. The return itself is not blocked.</p>
          <ul className="mt-3 grid gap-2 text-sm">
            {desk.failures.map((failure, index) => (
              <li key={`${failure.provider}-${index}`}>{failure.label}: {failure.error}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function IntegrationCard({
  icon,
  title,
  description,
  detail,
  action,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  detail: string | null;
  action: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-[#eceae4] bg-white px-4 py-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)] dark:border-border dark:bg-card">
      <div className="flex items-center gap-4">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-[#eceae4] bg-[#fafaf8] dark:border-border dark:bg-muted">
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold leading-5 text-[#1c1917] dark:text-foreground">{title}</h2>
          <p className="mt-1 text-sm leading-5 text-[#78716c] dark:text-muted-foreground">{description}</p>
          {detail ? <p className="mt-1 text-sm leading-5 text-[#78716c] dark:text-muted-foreground">{detail}</p> : null}
        </div>
        {action ? <div className="shrink-0 self-center">{action}</div> : null}
      </div>
      {Children.toArray(children).length > 0 ? <div className="mt-4 grid gap-3 border-t border-[#f0eeea] pt-4 dark:border-border">{children}</div> : null}
    </section>
  );
}

function connectAction({
  owner,
  configured,
  connected,
  href,
  label,
  provider,
  buttonClass = connectClass,
}: {
  owner: boolean;
  configured: boolean;
  connected: boolean;
  href: string;
  label: string;
  provider: string;
  buttonClass?: string;
}) {
  if (!owner) return null;
  if (connected) return <Disconnect provider={provider} />;
  if (!configured) return <span className="inline-flex h-9 items-center rounded-lg bg-[#e7e5e0] px-3.5 text-sm font-medium text-[#a8a29e]">{label}</span>;
  return <a className={buttonClass} href={href}>{label}</a>;
}

function statusLine(configured: boolean, connected: boolean, label: string, missing: string): string | null {
  if (!configured) return missing;
  if (!connected) return null;
  return label ? `Connected · ${label}` : "Connected";
}

function domainWarning(desk: IntegrationDesk): string | null {
  const email = desk.resend.fromEmail;
  const domain = email.split("@")[1] ?? "";
  if (!domain || desk.resend.domains.length === 0) return null;
  const match = desk.resend.domains.find((item) => item.name === domain || domain.endsWith(`.${item.name}`));
  if (!match || match.status === "verified") return match ? null : `${domain} still needs to be verified in Resend.`;
  switch (match.status) {
    case "pending":
    case "not_started":
      return `${match.name} still needs to be verified in Resend.`;
    case "partially_verified":
    case "partially_failed":
    case "failed":
      return `${match.name} could not be verified in Resend.`;
    default: {
      const exhaustive: never = match.status;
      return exhaustive;
    }
  }
}

function resendDetail(desk: IntegrationDesk): string | null {
  if (!desk.resend.configured) return "Resend sign-in is not set up yet.";
  if (!desk.resend.connected) return null;
  if (!desk.resend.fromEmail) return "Add the address mail comes from, then save.";
  return `Sending as ${formatFrom(desk.resend)}`;
}

function booksDetail(desk: IntegrationDesk): string | null {
  const status = statusLine(desk.quickbooks.configured, desk.quickbooks.connected, desk.quickbooks.label, "Add the Intuit client id and secret, then connect.");
  if (!desk.quickbooks.connected || desk.quickbooks.environment === "production") return status;
  return [status, "Sandbox company."].filter(Boolean).join(" ");
}

function Disconnect({ provider }: { provider: string }) {
  return (
    <form action={disconnectIntegration}>
      <input type="hidden" name="provider" value={provider} />
      <button type="submit" className={quietClass}>Disconnect</button>
    </form>
  );
}
