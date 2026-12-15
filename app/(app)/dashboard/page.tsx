import { SeasonDashboard, type DashboardFile, type DashboardTask } from "@/components/reports/season-dashboard";
import { effectiveAccess } from "@/lib/access";
import { requireProfile } from "@/lib/auth";
import { clerkPhotosByEmail, shownAvatar } from "@/lib/clerk-photos";
import { documentsForReturn } from "@/lib/client-home";
import { returnDataFormReady } from "@/lib/data-wizard";
import { emptyIntake } from "@/lib/filing-needs";
import { mapLimit } from "@/lib/map-limit";
import { requestThreads } from "@/lib/request-thread";
import { seasonFor } from "@/lib/season";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const staff = await requireProfile("staff");
  const store = getStore();
  const [profiles, tasks, returns, catalog] = await Promise.all([store.listProfiles(), store.listTasks(), store.listTeamReturns(), store.getFilingCatalog()]);
  const withReturns = new Set(returns.map((item) => item.profileId));
  const clients = profiles.filter((profile) => profile.role === "client" && !profile.archivedAt && withReturns.has(profile.id));
  const photos = await clerkPhotosByEmail(clients.map((client) => client.email));
  const access = effectiveAccess(staff);
  const loaded = await mapLimit(clients, 8, async (client) => {
    const [documents, signatures, identity, messages] = await Promise.all([
      store.listDocuments(client.id),
      store.listSignatures(client.id),
      access.identity ? store.getIdentity(client.id) : null,
      store.listMessages(client.id),
    ]);
    return { client, documents, signatures, identity, messages };
  });
  const files: DashboardFile[] = [];
  for (const { client, documents, signatures, identity, messages } of loaded) {
    const owned = returns.filter((item) => item.profileId === client.id);
    for (const item of owned) {
      const threads = requestThreads(messages.filter((message) => message.returnId === item.id));
      const season = seasonFor(
        client,
        signatures,
        documentsForReturn(item.id, documents, messages),
        item.desk.intakeAnswered ? { answered: true, needs: item.desk.filingNeeds } : emptyIntake(),
        catalog,
        { threads, filingTypeId: item.filingTypeId || item.taxpayerType, overrides: item.desk.documentOverrides },
        returnDataFormReady(client, item.desk, item.taxpayerType),
      );
      files.push({
        id: item.id,
        profileId: client.id,
        name: client.name,
        email: client.email,
        avatar: shownAvatar(client.id, client.avatarPath, client.email, photos),
        createdAt: client.createdAt,
        taxYear: item.taxYear,
        entity: item.entity,
        stage: item.stage,
        waitingOn: item.waitingOn,
        season,
        taxpayerType: item.taxpayerType,
        poa: access.signedForms ? signatures.some((signature) => signature.kind === "poa") : null,
        identity: access.identity ? Boolean(identity?.attested) : null,
      });
    }
  }
  const taskRows: DashboardTask[] = tasks.map((task) => ({
    kind: task.kind,
    status: task.status,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  }));

  // The dashboard snapshot is the time of this request.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  return <SeasonDashboard files={files} tasks={taskRows} now={now} name={staff.name || staff.email} />;
}
