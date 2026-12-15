import { AssignmentsEditor } from "@/components/settings/assignments-editor";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { isOwnerOrAdmin } from "@/lib/access";
import { autoSignForDocuments } from "@/lib/assignments";
import { requireSettingsPage } from "@/lib/auth";
import { signatureFingerprint } from "@/lib/firm-autosign";
import { listSendableSmartdocs } from "@/lib/smartdoc-delivery";
import { getStore } from "@/lib/store";
import { isActiveStaff } from "@/lib/teammates";

export const dynamic = "force-dynamic";

export default async function AssignmentsPage() {
  const actor = await requireSettingsPage();
  const store = getStore();
  const [assignments, profiles, signature, documents] = await Promise.all([
    store.getAssignments(),
    store.listProfiles(),
    store.readRepresentativeSignature(),
    listSendableSmartdocs(),
  ]);
  const signable = documents.filter((document) => document.kind !== "payment");
  const teammates = profiles
    .filter((person) => isActiveStaff(person))
    .map((person) => ({ id: person.id, name: person.name, email: person.email }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.email.localeCompare(b.email));
  const fingerprint = signature ? signatureFingerprint(signature) : null;

  return (
    <SettingsFrame title="Assignments" description="Who signs for the firm, which documents that signature can sign, and who a new file is handed to.">
      <AssignmentsEditor
        initial={{ ...assignments, autoSign: autoSignForDocuments(assignments.autoSign, signable) }}
        teammates={teammates}
        owner={isOwnerOrAdmin(actor)}
        signatureSrc={fingerprint ? `/files/firm-signature?v=${fingerprint.slice(0, 12)}` : null}
        documents={signable.map((document) => ({ id: document.id, name: document.name }))}
      />
    </SettingsFrame>
  );
}
