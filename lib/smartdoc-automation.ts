import { practiceTemplateSeeds, sendAutomationDocument } from "@/lib/smartdoc-delivery";
import { getStore } from "@/lib/store";
import { isActiveStaff } from "@/lib/teammates";

let flight: Promise<void> | null = null;

async function noteFailure(profileId: string, returnId: string, body: string) {
  const store = getStore();
  await store.ensureStaff();
  const author = (await store.listProfiles()).find((person) => isActiveStaff(person))?.id;
  if (!author) return;
  await store.addMessage({
    profileId,
    returnId,
    authorId: author,
    authorRole: "staff",
    kind: "note",
    body,
  });
}

async function catchUpDocuments(templateIds: string[]) {
  if (templateIds.length === 0) return;
  const returns = (await getStore().listTeamReturns()).filter((item) => !item.archivedAt && item.stage === "documents");
  for (const templateId of templateIds) {
    for (const item of returns) {
      try {
        const sent = await sendAutomationDocument(templateId, item.profileId, item.id);
        if (sent.skipped || !sent.error) continue;
        await noteFailure(item.profileId, item.id, `${sent.name} could not be sent. ${sent.error}`);
      } catch (error) {
        const detail = error instanceof Error && error.message ? error.message : "The document could not be sent.";
        await noteFailure(item.profileId, item.id, `A document could not be sent. ${detail}`);
      }
    }
  }
}

async function runEnsure() {
  const templates = await practiceTemplateSeeds();
  if (templates.length === 0) return;
  const store = getStore();
  const plan = await store.planSmartdocAutomations(templates);
  if (plan.catchUp.length === 0) return;
  await catchUpDocuments(plan.catchUp);
  await store.commitSmartdocAutomations(templates);
}

export function ensurePaymentAutomation(): Promise<void> {
  if (flight) return flight;
  flight = runEnsure().finally(() => {
    flight = null;
  });
  return flight;
}
