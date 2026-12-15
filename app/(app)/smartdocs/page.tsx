import { cookies } from "next/headers";
import { RememberLink } from "@/components/remember-view";
import { decodeView, viewCookie } from "@/lib/view-cookie";
import { LiniqoEmpty, liniqo } from "@/components/liniqo-empty";
import { AddPracticeDocuments } from "@/components/smartdocs/add-practice-documents";
import { SmartdocThumb } from "@/components/smartdocs/smartdoc-thumb";
import { NewSmartdocDialog } from "@/components/smartdocs/new-smartdoc-dialog";
import { SmartdocRowActions } from "@/components/smartdocs/smartdoc-row-actions";
import type { SmartdocRecipient } from "@/components/smartdocs/send-smartdoc-dialog";
import { Card, CardContent } from "@/components/ui/card";
import { isOwnerOrAdmin } from "@/lib/access";
import { requireProfile } from "@/lib/auth";
import { builderConfigured } from "@/lib/docuseal-builder";
import { packetDb, templatePreviewUrls } from "@/lib/docuseal";
import { bothPartyDocument, bothPartyDocuments, isBothPartyKind } from "@/lib/practice-smartdocs";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

type TemplateRow = {
  id: string;
  name: string;
  docuseal_template_id: number | null;
  kind: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

function writtenDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default async function SmartdocsPage({ searchParams }: { searchParams: Promise<{ archived?: string; party?: string }> }) {
  const staff = await requireProfile("staff");
  const canManage = isOwnerOrAdmin(staff);
  const params = await searchParams;
  const saved = decodeView((await cookies()).get(viewCookie.smartdocs)?.value);
  const view = params.archived === "1" ? "1" : params.party === "both" ? "both" : params.archived === "0" ? "0" : saved ?? "0";
  const archivedView = view === "1";
  const bothView = view === "both";
  const db = packetDb();
  const ready = builderConfigured();
  const templates: TemplateRow[] = [];
  const counts = new Map<string, { sent: number; completed: number }>();
  let previews = new Map<number, string>();
  if (db) {
    const [templateResult, packetResult, previewResult] = await Promise.all([
      db.from("signing_templates").select("id,name,docuseal_template_id,kind,archived_at,created_at,updated_at").order("updated_at", { ascending: false }),
      db.from("signing_packets").select("template_ref,status"),
      templatePreviewUrls(),
    ]);
    previews = previewResult;
    if (templateResult.error) throw templateResult.error;
    if (packetResult.error) throw packetResult.error;
    templates.push(...((templateResult.data ?? []) as TemplateRow[]));
    for (const packet of packetResult.data ?? []) {
      if (!packet.template_ref) continue;
      const current = counts.get(packet.template_ref) ?? { sent: 0, completed: 0 };
      current.sent += 1;
      if (packet.status === "completed") current.completed += 1;
      counts.set(packet.template_ref, current);
    }
  }
  const visible = templates.filter((template) => {
    if (archivedView) return Boolean(template.archived_at);
    if (template.archived_at) return false;
    if (bothView) return isBothPartyKind(template.kind);
    return true;
  });
  const missingPractice = bothPartyDocuments.filter((document) => !templates.some((template) => template.kind === document.kind && template.docuseal_template_id && !template.archived_at)).length;
  const archivedCount = templates.filter((template) => template.archived_at).length;
  const activeCount = templates.length - archivedCount;
  const store = getStore();
  const [profiles, returns] = await Promise.all([store.listProfiles(), store.listTeamReturns()]);
  const clients: SmartdocRecipient[] = profiles.filter((profile) => profile.role === "client").map((profile) => ({
    id: profile.id,
    label: profile.name || profile.email,
    returns: returns.filter((item) => item.profileId === profile.id).map((item) => ({
      id: item.id,
      label: `${item.taxYear} ${item.entity}`,
    })),
  }));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b px-6 py-4">
        <div className="max-w-2xl">
          <h1 className="text-base font-semibold">Smartdocs</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Build a document once in DocuSeal, then send that same template to each client. Engagement letters, payment authorizations, and Form 2848 are signed by the client and the firm.
          </p>
        </div>
        {canManage ? <NewSmartdocDialog disabled={!ready} /> : null}
      </header>
      <div className="flex shrink-0 items-center gap-4 border-b px-6 py-3 text-sm">
        <RememberLink href="/smartdocs?archived=0" view={viewCookie.smartdocs} value="0" className={!archivedView && !bothView ? "font-medium" : "text-muted-foreground"}>My smartdocs {activeCount}</RememberLink>
        <RememberLink href="/smartdocs?party=both" view={viewCookie.smartdocs} value="both" className={bothView ? "font-medium" : "text-muted-foreground"}>Firm and client</RememberLink>
        <RememberLink href="/smartdocs?archived=1" view={viewCookie.smartdocs} value="1" className={archivedView ? "font-medium" : "text-muted-foreground"}>Archived smartdocs {archivedCount}</RememberLink>
      </div>
      {!ready ? (
        <p className="max-w-2xl px-6 py-4 text-sm text-muted-foreground">
          Sign in at the{" "}
          <a className="underline" href="https://console.docuseal.com/embedding/builder">DocuSeal form builder</a>
          {" "}and copy the admin email into DOCUSEAL_USER_EMAIL. The API key is in that same console, and the webhook secret is sent to /api/docuseal. Templates are stored in Supabase, so SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required too. Restart the dev server after saving .env.local.
        </p>
      ) : null}
      <div className="min-h-0 flex-1 overflow-auto px-6 py-4">
        {bothView && canManage ? <AddPracticeDocuments missing={missingPractice} /> : null}
        {visible.length === 0 ? (
          <LiniqoEmpty {...(archivedView ? liniqo.archive : liniqo.contract)}>{archivedView ? "No archived documents." : bothView ? "The engagement letter, payment authorization, and Form 2848 appear here once they are saved." : "No documents yet."}</LiniqoEmpty>
        ) : (
          <Card>
            <CardContent>
              <ul>
                <li className="hidden grid-cols-[minmax(0,1.4fr)_4.5rem_6.5rem_8rem_8rem_auto] items-center gap-3 border-b px-1 pb-2 text-xs text-muted-foreground lg:grid">
                  <span>Name</span>
                  <span>Sent</span>
                  <span>Completed</span>
                  <span>Created</span>
                  <span>Updated</span>
                  <span className="text-end">Actions</span>
                </li>
                {visible.map((template) => {
                  const count = counts.get(template.id) ?? { sent: 0, completed: 0 };
                  return (
                    <li key={template.id} className="border-b py-3 last:border-b-0">
                      <div className="grid items-center gap-3 lg:grid-cols-[minmax(0,1.4fr)_4.5rem_6.5rem_8rem_8rem_auto]">
                        <div className="flex min-w-0 items-center gap-3">
                          <SmartdocThumb src={template.docuseal_template_id ? previews.get(template.docuseal_template_id) ?? null : null} name={template.name} />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{template.name}</p>
                            {bothPartyDocument(template.kind) ? <p className="text-xs text-muted-foreground">Client and firm both sign</p> : null}
                          </div>
                        </div>
                        <p className="text-sm tabular-nums">{count.sent}</p>
                        <p className="text-sm tabular-nums">{count.completed}</p>
                        <p className="text-sm text-muted-foreground">{writtenDate(template.created_at)}</p>
                        <p className="text-sm text-muted-foreground">{writtenDate(template.updated_at)}</p>
                        <SmartdocRowActions
                          id={template.id}
                          name={template.name}
                          archived={Boolean(template.archived_at)}
                          saved={Boolean(template.docuseal_template_id)}
                          engagement={template.kind === "engagement"}
                          clients={clients}
                          canManage={canManage}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
