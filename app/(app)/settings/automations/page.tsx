import { AutomationDesk } from "@/components/settings/automation-desk";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { signsAutomatically } from "@/lib/assignments";
import { requireSettingsPage } from "@/lib/auth";
import { ensurePaymentAutomation } from "@/lib/smartdoc-automation";
import { listSendableSmartdocs } from "@/lib/smartdoc-delivery";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function AutomationsPage() {
  await requireSettingsPage();
  await ensurePaymentAutomation();
  const store = getStore();
  const [rules, tags, documents, assignments] = await Promise.all([store.listAutomations(), store.listTags(), listSendableSmartdocs(), store.getAssignments()]);

  return (
    <SettingsFrame title="Automations" description="Move a return, send an email, send a document, or change a tag when something happens.">
      <AutomationDesk
        rules={rules}
        tags={tags}
        documents={documents.map((document) => ({
          id: document.id,
          name: document.name,
          autoSign: signsAutomatically(assignments.autoSign, document),
        }))}
        signer={{ name: assignments.signerName, email: assignments.signerEmail }}
      />
    </SettingsFrame>
  );
}
