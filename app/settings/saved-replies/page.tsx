import { EmailMessages } from "@/components/settings/email-messages";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { requireProfile } from "@/lib/auth";
import { defaultEmailTemplates } from "@/lib/email-templates";
import { getIntegrations } from "@/lib/integrations/repository";
import { readResendConfig } from "@/lib/integrations/resend";

export const dynamic = "force-dynamic";

export default async function SavedRepliesPage() {
  const staff = await requireProfile("staff");
  let templates = defaultEmailTemplates();
  try {
    const connection = await getIntegrations().readConnection("resend");
    templates = readResendConfig(connection?.config).templates;
  } catch (error) {
    console.error(error);
  }

  return (
    <SettingsFrame layout="page" title="Saved replies" description="Choose an email and change how it reads.">
      <EmailMessages owner={staff.staffRank === "owner"} templates={templates} />
    </SettingsFrame>
  );
}
