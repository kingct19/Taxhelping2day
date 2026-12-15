import { EmailMessages } from "@/components/settings/email-messages";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { isOwnerOrAdmin } from "@/lib/access";
import { requireSettingsPage } from "@/lib/auth";
import { defaultEmailTemplates } from "@/lib/email-templates";
import { getIntegrations } from "@/lib/integrations/repository";
import { readResendConfig } from "@/lib/integrations/resend";

export const dynamic = "force-dynamic";

export default async function EmailTemplatesPage() {
  const staff = await requireSettingsPage();
  let templates = defaultEmailTemplates();
  try {
    const connection = await getIntegrations().readConnection("resend");
    templates = readResendConfig(connection?.config).templates;
  } catch (error) {
    console.error(error);
  }

  return (
    <SettingsFrame layout="page" title="Email templates" description="Choose an email the app sends and change how it reads.">
      <EmailMessages owner={isOwnerOrAdmin(staff)} templates={templates} />
    </SettingsFrame>
  );
}
