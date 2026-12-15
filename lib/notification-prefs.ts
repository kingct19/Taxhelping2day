import type { Profile } from "@/lib/types";

export const notificationEvents = ["assigned", "reply", "activity", "mention", "review", "due", "digest"] as const;
export type NotificationEvent = (typeof notificationEvents)[number];

export type NotificationChannel = Record<NotificationEvent, boolean>;

export type NotificationPrefs = {
  email: NotificationChannel;
  push: NotificationChannel;
  quiet: boolean;
  quietFrom: string;
  quietTo: string;
};

export type NotificationMailStatus = "pending" | "held" | "sent";
export type NotificationMailChannel = "email" | "app";

export type NotificationMail = {
  id: string;
  profileId: string;
  event: NotificationEvent;
  subject: string;
  body: string;
  dedupeKey: string;
  status: NotificationMailStatus;
  channel: NotificationMailChannel;
  createdAt: string;
  sentAt: string | null;
};

const hours = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, "0")}:00`);

export function defaultNotificationPrefs(): NotificationPrefs {
  return {
    email: {
      assigned: true,
      reply: false,
      activity: true,
      mention: true,
      review: true,
      due: false,
      digest: true,
    },
    push: {
      assigned: true,
      reply: true,
      activity: true,
      mention: true,
      review: true,
      due: true,
      digest: false,
    },
    quiet: false,
    quietFrom: "22:00",
    quietTo: "07:00",
  };
}

function channel(value: unknown, fallback: NotificationChannel): NotificationChannel {
  const row = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const next = { ...fallback };
  for (const event of notificationEvents) {
    if (typeof row[event] === "boolean") next[event] = row[event];
  }
  return next;
}

function hour(value: unknown, fallback: string): string {
  return typeof value === "string" && hours.includes(value) ? value : fallback;
}

export function parseNotificationPrefs(value: unknown): NotificationPrefs {
  const fallback = defaultNotificationPrefs();
  const row = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return {
    email: channel(row.email, fallback.email),
    push: channel(row.push, fallback.push),
    quiet: row.quiet === true,
    quietFrom: hour(row.quietFrom, fallback.quietFrom),
    quietTo: hour(row.quietTo, fallback.quietTo),
  };
}

export function centralParts(now: Date): { stamp: string; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const read = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const stamp = `${read("year")}-${read("month")}-${read("day")}`;
  return { stamp, minutes: Number(read("hour")) * 60 + Number(read("minute")) };
}

function clockMinutes(value: string): number {
  const [hour, minute] = value.split(":");
  return Number(hour) * 60 + Number(minute);
}

export function inQuietHours(prefs: NotificationPrefs, now: Date): boolean {
  if (!prefs.quiet) return false;
  const from = clockMinutes(prefs.quietFrom);
  const to = clockMinutes(prefs.quietTo);
  if (from === to) return false;
  const { minutes } = centralParts(now);
  if (from < to) return minutes >= from && minutes < to;
  return minutes >= from || minutes < to;
}

export function addDays(stamp: string, days: number): string {
  const [year, month, day] = stamp.split("-").map(Number);
  const date = new Date(Date.UTC(year, (month || 1) - 1, day || 1));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function mentionedStaff(body: string, people: Profile[], authorId: string): Profile[] {
  const found: Profile[] = [];
  for (const person of people) {
    if (person.id === authorId || person.role !== "staff" || person.staffStatus !== "active") continue;
    const names = [person.name.trim(), person.email.trim(), person.email.split("@")[0] ?? ""].filter((name) => name.length >= 2);
    const hit = names.some((name) => new RegExp(`@${escapeRegExp(name)}\\b`, "i").test(body));
    if (hit) found.push(person);
  }
  return found;
}
