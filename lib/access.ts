import type { StaffRank } from "@/lib/teammates";
import type { Message } from "@/lib/types";

export const accessAreas = ["documents", "signedForms", "intake", "identity", "billing"] as const;

export type AccessArea = (typeof accessAreas)[number];

export type StaffAccess = Record<AccessArea, boolean>;

type Viewer = { id: string; role: string; staffRank: StaffRank; staffAccess?: StaffAccess | null };

export function noStaffAccess(): StaffAccess {
  return { documents: false, signedForms: false, intake: false, identity: false, billing: false };
}

export function fullStaffAccess(): StaffAccess {
  return { documents: true, signedForms: true, intake: true, identity: true, billing: true };
}

export function parseStaffAccess(value: unknown): StaffAccess | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const access = noStaffAccess();
  for (const area of accessAreas) {
    if (typeof row[area] !== "boolean") return null;
    access[area] = row[area];
  }
  return access;
}

export function readableStaffAccess(value: unknown): StaffAccess {
  return parseStaffAccess(value) ?? noStaffAccess();
}

export function isOwnerOrAdmin(profile: { role: string; staffRank: StaffRank }): boolean {
  if (profile.role !== "staff") return false;
  switch (profile.staffRank) {
    case "owner":
    case "admin":
      return true;
    case "staff":
      return false;
    default: {
      const exhaustive: never = profile.staffRank;
      return exhaustive;
    }
  }
}

export function effectiveAccess(profile: Viewer): StaffAccess {
  if (profile.role !== "staff") return fullStaffAccess();
  if (isOwnerOrAdmin(profile)) return fullStaffAccess();
  return readableStaffAccess(profile.staffAccess);
}

export function canView(profile: Viewer, area: AccessArea, ownerProfileId?: string): boolean {
  if (profile.role === "client") return ownerProfileId === undefined || ownerProfileId === profile.id;
  if (profile.role !== "staff") return false;
  return effectiveAccess(profile)[area];
}

export function canImportClients(profile: Viewer): boolean {
  return profile.role === "staff" && canView(profile, "intake");
}

export function canManageAccess(actor: { id: string; role: string; staffRank: StaffRank }, target?: { id: string; role: string; staffRank: StaffRank }): boolean {
  if (!isOwnerOrAdmin(actor)) return false;
  if (!target) return true;
  return target.role === "staff" && target.staffRank === "staff" && target.id !== actor.id;
}

export function accessAreaCopy(area: AccessArea): { label: string; hint: string } {
  switch (area) {
    case "documents":
      return { label: "Documents", hint: "Uploaded W-2s, 1099s, prior returns, photo IDs, and signing packets." };
    case "signedForms":
      return { label: "Signed forms", hint: "Signed engagement letters, power of attorney, and bank forms." };
    case "intake":
      return { label: "Intake details", hint: "The full intake questionnaire: spouse, dependents, income, and business answers." };
    case "identity":
      return { label: "Identity", hint: "Last four of taxpayer IDs and identity verification notes." };
    case "billing":
      return { label: "Billing", hint: "Invoices, quotes, and payment details." };
    default: {
      const exhaustive: never = area;
      return exhaustive;
    }
  }
}

export function lockedMessage(area: AccessArea): string {
  return `Ask an owner or admin for access to ${accessAreaCopy(area).label.toLowerCase()}.`;
}

export function withoutFileDetails<T extends Pick<Message, "body" | "documentId" | "attachments">>(messages: T[], access: StaffAccess): T[] {
  if (access.documents) return messages;
  return messages.map((message) => {
    if (!message.documentId && message.attachments.length === 0) return message;
    return { ...message, body: message.documentId ? "A file was added." : message.body, attachments: [] };
  });
}
