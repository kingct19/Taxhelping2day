import { IntegrationsDesk } from "@/components/settings/integrations-desk";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { requireSettingsPage } from "@/lib/auth";
import { loadIntegrationDesk } from "@/lib/integrations/desk";

export const dynamic = "force-dynamic";

export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const staff = await requireSettingsPage();
  const query = await searchParams;
  const desk = await loadIntegrationDesk(staff.staffRank === "owner", query.error ?? null);

  return (
      <SettingsFrame layout="page" title="Integrations" description="Connect the portal with the tools the firm already uses to file client folders, update the board, and send invoices.">
      <IntegrationsDesk desk={desk} />
    </SettingsFrame>
  );
}
