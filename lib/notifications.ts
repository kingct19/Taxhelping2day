import { packTemplateSend, unpackTemplateSend, type EmailTemplateId } from "@/lib/email-templates";
import { firm, siteUrl } from "@/lib/firm";
import { firmSender, renderFirmEmail, sendFirmEmail } from "@/lib/integrations/resend";
import {
  addDays,
  centralParts,
  inQuietHours,
  mentionedStaff,
  type NotificationEvent,
} from "@/lib/notification-prefs";
import type { Stage } from "@/lib/return-workflow";
import { getStore } from "@/lib/store";
import { isActiveStaff } from "@/lib/teammates";

export async function notificationMailReady(): Promise<boolean> {
  return Boolean(await firmSender());
}

function clip(value: string): string {
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > 240 ? `${text.slice(0, 237)}...` : text;
}

async function deliver(mail: { id: string; profileId: string; subject: string; body: string }): Promise<"sent" | "failed" | "unconfigured"> {
  const sender = await firmSender();
  if (!sender) return "unconfigured";
  const person = await getStore().getProfile(mail.profileId);
  if (!person?.email) {
    console.error(`Notification mail ${mail.id} has no recipient email.`);
    await getStore().markNotificationSent(mail.id);
    return "sent";
  }
  const packed = unpackTemplateSend(mail.body);
  const result = await sendFirmEmail({
    to: person.email,
    subject: mail.subject,
    text: packed?.text ?? mail.body,
    templateId: packed?.template,
    variables: packed?.variables,
  });
  if (result.error) {
    console.error(result.error);
    return result.error === "Connect Resend under Integrations." ? "unconfigured" : "failed";
  }
  await getStore().markNotificationSent(mail.id);
  return "sent";
}

export async function flushNotificationMail(now = new Date()): Promise<void> {
  const store = getStore();
  const waiting = await store.listNotificationMail(["pending", "held"]);
  for (const mail of waiting) {
    if (mail.channel !== "email") continue;
    if (mail.status === "held") {
      const prefs = await store.getNotificationPrefs(mail.profileId);
      if (inQuietHours(prefs, now)) continue;
    }
    const outcome = await deliver(mail);
    if (outcome === "unconfigured") break;
  }
}

async function queue(input: {
  profileId: string;
  event: NotificationEvent;
  subject: string;
  body: string;
  dedupeKey: string;
  actorId?: string;
  template?: EmailTemplateId;
  variables?: Record<string, string>;
}): Promise<void> {
  if (input.actorId && input.actorId === input.profileId) return;
  const store = getStore();
  const person = await store.getProfile(input.profileId);
  if (!person || !isActiveStaff(person)) return;
  const prefs = await store.getNotificationPrefs(person.id);
  const now = new Date();
  if (prefs.push[input.event]) {
    await store.enqueueNotification({
      profileId: person.id,
      event: input.event,
      subject: input.subject,
      body: input.body,
      dedupeKey: input.dedupeKey,
      channel: "app",
      status: "sent",
    });
  }
  if (!prefs.email[input.event]) return;
  await store.enqueueNotification({
    profileId: person.id,
    event: input.event,
    subject: input.subject,
    body: input.template && input.variables ? packTemplateSend({ template: input.template, variables: input.variables, text: input.body }) : input.body,
    dedupeKey: input.dedupeKey,
    channel: "email",
    status: inQuietHours(prefs, now) ? "held" : "pending",
  });
  if (!inQuietHours(prefs, now)) await flushNotificationMail(now);
}

async function safely(work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    console.error(error);
  }
}

export async function notifyAssignment(input: { staffId: string; actorId: string; clientName: string; profileId: string; returnId: string; year: number; entity: string }): Promise<void> {
  await safely(async () => {
    const href = `${siteUrl}/returns/${input.profileId}/${input.returnId}`;
    const variables = {
      client_name: input.clientName,
      year: String(input.year),
      entity: input.entity,
      link: href,
      firm_name: firm.name,
    };
    const mail = await renderFirmEmail("assigned", variables);
    await queue({
      profileId: input.staffId,
      actorId: input.actorId,
      event: "assigned",
      template: "assigned",
      variables,
      dedupeKey: `assigned:${input.returnId}:${input.staffId}:${new Date().toISOString().slice(0, 16)}`,
      subject: mail.subject,
      body: mail.body,
    });
  });
}

export async function notifyReviewer(input: { staffId: string; actorId: string; clientName: string; profileId: string; returnId: string; year: number; entity: string }): Promise<void> {
  await safely(async () => {
    const href = `${siteUrl}/returns/${input.profileId}/${input.returnId}`;
    const variables = {
      client_name: input.clientName,
      year: String(input.year),
      entity: input.entity,
      link: href,
      firm_name: firm.name,
    };
    const mail = await renderFirmEmail("review", variables);
    await queue({
      profileId: input.staffId,
      actorId: input.actorId,
      event: "review",
      template: "review",
      variables,
      dedupeKey: `review:${input.returnId}:${input.staffId}:${new Date().toISOString().slice(0, 16)}`,
      subject: mail.subject,
      body: mail.body,
    });
  });
}

export async function notifyClientReply(input: { clientId: string; clientName: string; body: string }): Promise<void> {
  await safely(() => notifyClientReplyNow(input));
}

async function notifyClientReplyNow(input: { clientId: string; clientName: string; body: string }): Promise<void> {
  const store = getStore();
  const returns = (await store.listTeamReturns()).filter((item) => item.profileId === input.clientId && openReturn(item.stage) && item.owner);
  const recipients = new Set(returns.flatMap((item) => (item.owner ? [item.owner] : [])));
  if (recipients.size === 0) {
    const inbox = await store.listInbox();
    const assignee = inbox.conversations.find((item) => item.profileId === input.clientId && item.assigneeId)?.assigneeId;
    if (assignee) recipients.add(assignee);
  }
  const href = `${siteUrl}/inbox?id=${input.clientId}`;
  const variables = {
    client_name: input.clientName,
    message: clip(input.body),
    link: href,
    firm_name: firm.name,
  };
  const mail = await renderFirmEmail("reply", variables);
  for (const profileId of recipients) {
    await queue({
      profileId,
      event: "reply",
      template: "reply",
      variables,
      dedupeKey: "",
      subject: mail.subject,
      body: mail.body,
    });
  }
}

export async function notifyNoteMentions(input: { authorId: string; clientId: string; body: string; href: string }): Promise<void> {
  await safely(() => notifyNoteMentionsNow(input));
}

async function notifyNoteMentionsNow(input: { authorId: string; clientId: string; body: string; href: string }): Promise<void> {
  const store = getStore();
  const people = await store.listProfiles();
  const hits = mentionedStaff(input.body, people, input.authorId);
  if (hits.length === 0) return;
  await store.markMentioned(input.clientId);
  const author = people.find((person) => person.id === input.authorId);
  const who = author?.name || author?.email || "A teammate";
  const variables = {
    author: who,
    message: clip(input.body),
    link: input.href,
    firm_name: firm.name,
  };
  const mail = await renderFirmEmail("mention", variables);
  for (const person of hits) {
    await queue({
      profileId: person.id,
      actorId: input.authorId,
      event: "mention",
      template: "mention",
      variables,
      dedupeKey: "",
      subject: mail.subject,
      body: mail.body,
    });
  }
}

function openReturn(stage: Stage): boolean {
  switch (stage) {
    case "lead":
    case "onboarding":
    case "documents":
    case "preparation":
    case "review":
    case "approval":
    case "filing":
      return true;
    case "delivery":
    case "renewal":
    case "canceled":
      return false;
    default: {
      const exhaustive: never = stage;
      return exhaustive;
    }
  }
}

export async function runNotificationSchedule(now = new Date()): Promise<void> {
  await safely(() => runNotificationScheduleNow(now));
}

async function runNotificationScheduleNow(now: Date): Promise<void> {
  await flushNotificationMail(now);
  const store = getStore();
  const { stamp } = centralParts(now);
  const soon = addDays(stamp, 3);
  const week = addDays(stamp, 7);
  const [returns, people] = await Promise.all([store.listTeamReturns(), store.listProfiles()]);
  const names = new Map(people.map((person) => [person.id, person.name || person.email]));
  for (const item of returns) {
    if (!item.owner || !item.due || !openReturn(item.stage)) continue;
    if (item.due < stamp || item.due > soon) continue;
    const client = names.get(item.profileId) || item.entity;
    const variables = {
      client_name: client,
      year: String(item.taxYear),
      entity: item.entity,
      due: item.due,
      link: `${siteUrl}/returns/${item.profileId}/${item.id}`,
      firm_name: firm.name,
    };
    const mail = await renderFirmEmail("due", variables);
    await queue({
      profileId: item.owner,
      event: "due",
      template: "due",
      variables,
      dedupeKey: `due:${item.id}:${item.due}`,
      subject: mail.subject,
      body: mail.body,
    });
  }
  for (const person of people) {
    if (!isActiveStaff(person)) continue;
    const owned = returns.filter((item) => item.owner === person.id && openReturn(item.stage) && !item.archivedAt);
    if (owned.length === 0) continue;
    const coming = owned.filter((item) => item.due && item.due >= stamp && item.due <= week);
    const lines = owned.slice(0, 8).map((item) => `- ${item.taxYear} ${item.entity}${item.due ? `, due ${item.due}` : ""}`);
    const more = owned.length > lines.length ? `\nAnd ${owned.length - lines.length} more.` : "";
    const variables = {
      firm_name: firm.name,
      date: stamp,
      summary: `You have ${owned.length} open ${owned.length === 1 ? "return" : "returns"}. ${coming.length} ${coming.length === 1 ? "is" : "are"} due within 7 days.`,
      lines: `${lines.join("\n")}${more}`,
      link: `${siteUrl}/returns`,
    };
    const mail = await renderFirmEmail("digest", variables);
    await queue({
      profileId: person.id,
      event: "digest",
      template: "digest",
      variables,
      dedupeKey: `digest:${person.id}:${stamp}`,
      subject: mail.subject,
      body: mail.body,
    });
  }
  await flushNotificationMail(now);
}
