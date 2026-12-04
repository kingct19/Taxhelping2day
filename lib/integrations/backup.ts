import { readGoogleConfig } from "@/lib/integrations/config";
import { copyDriveFile, createDriveFolder, googleRoot, listDriveChildren, uploadDriveFile } from "@/lib/integrations/google";
import { exportMondayBoard, mondayConfig } from "@/lib/integrations/monday";
import { getIntegrations } from "@/lib/integrations/repository";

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

export async function runBackup(now: Date, slot: BackupSlot): Promise<{ ok: true; skipped?: string; copied?: number }> {
  if (!backupShouldRun(now, slot)) return { ok: true, skipped: "Noon backups start January 15." };
  const target = await backupFolderId();
  if (!target) return { ok: true, skipped: "Set a Google Drive backup folder before this schedule can copy files." };
  const root = await googleRoot();
  if (!root?.rootFolderId) return { ok: true, skipped: "Google Drive is not connected." };
  const { stamp } = centralDate(now);
  const folder = await createDriveFolder(target, slot === "noon" ? `${stamp}-noon` : stamp);
  const monday = await mondayConfig();
  if (monday?.boardId) {
    const rows = await exportMondayBoard(monday.boardId);
    await uploadDriveFile(folder.id, `monday-${stamp}.json`, "application/json", Buffer.from(JSON.stringify(rows)));
  }
  const budget = { left: 150 };
  await copyTree(root.rootFolderId, folder.id, budget, target);
  return { ok: true, copied: 150 - budget.left };
}

async function copyTree(sourceId: string, destId: string, budget: { left: number }, skipId: string): Promise<void> {
  const children = await listDriveChildren(sourceId);
  for (const child of children) {
    if (budget.left <= 0) return;
    if (child.id === skipId) continue;
    if (child.folder) {
      const folder = await createDriveFolder(destId, child.name);
      budget.left -= 1;
      await copyTree(child.id, folder.id, budget, skipId);
      continue;
    }
    await copyDriveFile(child.id, destId, child.name);
    budget.left -= 1;
  }
}
