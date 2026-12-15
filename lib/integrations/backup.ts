import { isOwnerOrAdmin } from "@/lib/access";
import { exportBucket } from "@/lib/integrations/bucket-backup";
import { readGoogleConfig } from "@/lib/integrations/config";
import { copyDriveFile, createDriveFolder, googleRoot, listDriveChildren, uploadDriveFile } from "@/lib/integrations/google";
import { exportMondayBoard, mondayConfig } from "@/lib/integrations/monday";
import { getIntegrations } from "@/lib/integrations/repository";
import { sendFirmEmail } from "@/lib/integrations/resend";
import { mapLimit } from "@/lib/map-limit";
import { reportError } from "@/lib/monitoring";
import { getStore } from "@/lib/store";
import { isActiveStaff } from "@/lib/teammates";

export type BackupSlot = "night" | "noon";

export function backupSlot(value: string | null): BackupSlot | null {
  if (value === "night" || value === "noon") return value;
  return null;
}

export function centralDate(now: Date): { month: number; day: number; stamp: string } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value ?? "0000";
  const month = Number(parts.find((part) => part.type === "month")?.value ?? "0");
  const day = Number(parts.find((part) => part.type === "day")?.value ?? "0");
  return { month, day, stamp: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}` };
}

export function backupShouldRun(now: Date, slot: BackupSlot): boolean {
  if (slot === "night") return true;
  const { month, day } = centralDate(now);
  return month > 1 || (month === 1 && day >= 15);
}

export async function backupFolderId(): Promise<string> {
  const fromEnv = process.env.BACKUP_DRIVE_FOLDER_ID?.trim() ?? "";
  if (fromEnv) return fromEnv;
  const connection = await getIntegrations().readConnection("google");
  return readGoogleConfig(connection?.config).backupFolderId.trim();
}

export type BackupResult = {
  ok: boolean;
  skipped?: string;
  copied?: number;
  uploaded?: number;
  unfinished?: string;
};

const timeBudgetMs = 240_000;

export async function runBackup(now: Date, slot: BackupSlot): Promise<BackupResult> {
  if (!backupShouldRun(now, slot)) return { ok: true, skipped: "Noon backups start January 15." };
  const target = await backupFolderId();
  if (!target) return skipped("Set a Google Drive backup folder before this schedule can copy files.");
  const root = await googleRoot();
  if (!root?.rootFolderId) return skipped("Google Drive is not connected.");
  const deadline = Date.now() + timeBudgetMs;
  const bucket = await exportBucket(target, deadline);
  const { stamp } = centralDate(now);
  const folder = await createDriveFolder(target, slot === "noon" ? `${stamp}-noon` : stamp);
  const monday = await mondayConfig();
  if (monday?.boardId) {
    const rows = await exportMondayBoard(monday.boardId);
    await uploadDriveFile(folder.id, `monday-${stamp}.json`, "application/json", Buffer.from(JSON.stringify(rows)));
  }
  const tree = { copied: 0, unfinished: false, deadline };
  await copyTree(root.rootFolderId, folder.id, tree, target);
  const gaps = [
    bucket && bucket.remaining > 0 ? `${bucket.remaining} portal files are still waiting and will copy on the next run` : "",
    tree.unfinished ? `the Drive copy in ${folder.name} stopped early after ${tree.copied} items` : "",
  ].filter(Boolean);
  const unfinished = gaps.length ? `The backup ran out of time: ${gaps.join("; ")}.` : undefined;
  if (unfinished) await alertBackup(unfinished);
  return { ok: true, copied: tree.copied, uploaded: bucket?.uploaded ?? 0, ...(unfinished ? { unfinished } : {}) };
}

async function skipped(reason: string): Promise<BackupResult> {
  await alertBackup(`The backup was skipped. ${reason}`);
  return { ok: true, skipped: reason };
}

export async function alertBackup(problem: string): Promise<void> {
  reportError("Backup problem", new Error(problem));
  try {
    const staff = (await getStore().listProfiles()).filter((profile) => profile.role === "staff" && isActiveStaff(profile) && isOwnerOrAdmin(profile));
    for (const person of staff) {
      if (!person.email) continue;
      const sent = await sendFirmEmail({ to: person.email, subject: "Backup needs attention", text: `${problem}\n\nOpen Settings > Integrations to check Google Drive.` });
      if (sent.error) reportError("Backup alert email failed", new Error(sent.error));
    }
  } catch (error) {
    reportError("Backup alert failed", error);
  }
}

async function copyTree(sourceId: string, destId: string, tree: { copied: number; unfinished: boolean; deadline: number }, skipId: string): Promise<void> {
  const children = await listDriveChildren(sourceId);
  await mapLimit(children, 4, async (child) => {
    if (child.id === skipId) return;
    if (Date.now() > tree.deadline) {
      tree.unfinished = true;
      return;
    }
    if (child.folder) {
      const folder = await createDriveFolder(destId, child.name);
      tree.copied += 1;
      await copyTree(child.id, folder.id, tree, skipId);
      return;
    }
    await copyDriveFile(child.id, destId, child.name);
    tree.copied += 1;
  });
}
