export const emailTemplateIds = [
  "reminder",
  "correction",
  "message",
  "requested",
  "sign_ready",
  "filing_accepted",
  "filing_rejected",
  "assigned",
  "review",
  "mention",
  "reply",
  "activity",
  "due",
  "digest",
] as const;
export type EmailTemplateId = (typeof emailTemplateIds)[number];

export type EmailTemplate = { subject: string; body: string };
export type EmailTemplates = Record<EmailTemplateId, EmailTemplate>;

export const emailTemplateFields: { id: EmailTemplateId; label: string; audience: "Clients" | "Team"; tokens: string }[] = [
  { id: "reminder", label: "Reminder to send a document", audience: "Clients", tokens: "{{client_name}} {{firm_name}} {{portal_link}} {{item}}" },
  { id: "correction", label: "Ask them to send a file again", audience: "Clients", tokens: "{{client_name}} {{firm_name}} {{portal_link}} {{reason}}" },
  { id: "message", label: "You have a new message", audience: "Clients", tokens: "{{client_name}} {{firm_name}} {{portal_link}}" },
  { id: "requested", label: "New items requested", audience: "Clients", tokens: "{{client_name}} {{firm_name}} {{portal_link}}" },
  { id: "sign_ready", label: "Your return is ready to review and sign", audience: "Clients", tokens: "{{client_name}} {{year}} {{firm_name}} {{portal_link}}" },
  { id: "filing_accepted", label: "Your return was accepted", audience: "Clients", tokens: "{{client_name}} {{year}} {{place}} {{firm_name}} {{portal_link}}" },
  { id: "filing_rejected", label: "Your return needs a correction from you", audience: "Clients", tokens: "{{client_name}} {{year}} {{place}} {{firm_name}} {{portal_link}}" },
  { id: "assigned", label: "A return was assigned to you", audience: "Team", tokens: "{{client_name}} {{year}} {{entity}} {{link}} {{firm_name}}" },
  { id: "review", label: "A return is ready for your review", audience: "Team", tokens: "{{client_name}} {{year}} {{entity}} {{link}} {{firm_name}}" },
  { id: "mention", label: "Someone mentioned you", audience: "Team", tokens: "{{author}} {{message}} {{link}} {{firm_name}}" },
  { id: "reply", label: "A client sent a message", audience: "Team", tokens: "{{client_name}} {{message}} {{link}} {{firm_name}}" },
  { id: "activity", label: "A client uploaded, signed, or canceled", audience: "Team", tokens: "{{client_name}} {{action}} {{link}} {{firm_name}}" },
  { id: "due", label: "A return is due soon", audience: "Team", tokens: "{{client_name}} {{year}} {{entity}} {{due}} {{link}} {{firm_name}}" },
  { id: "digest", label: "Morning summary", audience: "Team", tokens: "{{firm_name}} {{date}} {{summary}} {{lines}} {{link}}" },
];

export function defaultEmailTemplates(): EmailTemplates {
  return {
    reminder: {
      subject: "An item is waiting in your tax portal",
      body: "Please sign in to review your outstanding document request. {{portal_link}}",
    },
    correction: {
      subject: "A document needs a correction",
      body: "A document on your tax return needs a correction. Sign in to see what to send. {{portal_link}}",
    },
    message: {
      subject: "You have a new message from {{firm_name}}",
      body: "Hi {{client_name}},\n\n{{firm_name}} sent you a message. Sign in to your portal to read it and reply.\n\n{{portal_link}}",
    },
    requested: {
      subject: "{{firm_name}} needs a few items from you",
      body: "Hi {{client_name}},\n\nWe added the documents we need for your return to your portal. Sign in to see the list and upload them.\n\n{{portal_link}}",
    },
    sign_ready: {
      subject: "Your {{year}} return is ready to review and sign",
      body: "Hi {{client_name}},\n\nYour {{year}} return is ready. Sign in to review it and sign Form 8879 so we can e-file.\n\n{{portal_link}}",
    },
    filing_accepted: {
      subject: "Your {{year}} {{place}} return was accepted",
      body: "Hi {{client_name}},\n\nGood news: your {{year}} {{place}} return was accepted. Your copy is in your portal.\n\n{{portal_link}}",
    },
    filing_rejected: {
      subject: "Your {{year}} {{place}} return needs a correction",
      body: "Hi {{client_name}},\n\nYour {{year}} {{place}} return was rejected, and we need something from you before we can send it again. Sign in to see what to fix.\n\n{{portal_link}}",
    },
    activity: {
      subject: "{{client_name}} {{action}}",
      body: "{{client_name}} {{action}}.\n\n{{link}}",
    },
    assigned: {
      subject: "You're assigned to {{entity}}",
      body: "You are the preparer for {{client_name}}, {{year}} {{entity}}.\n\n{{link}}",
    },
    review: {
      subject: "You're the reviewer for {{entity}}",
      body: "{{client_name}}'s {{year}} {{entity}} return was assigned to you for review.\n\n{{link}}",
    },
    mention: {
      subject: "{{author}} mentioned you",
      body: "{{author}} mentioned you: {{message}}\n\n{{link}}",
    },
    reply: {
      subject: "New message from {{client_name}}",
      body: "{{client_name}} wrote: {{message}}\n\n{{link}}",
    },
    due: {
      subject: "{{entity}} is due {{due}}",
      body: "{{client_name}}'s {{year}} {{entity}} return is due {{due}}.\n\n{{link}}",
    },
    digest: {
      subject: "Your {{firm_name}} desk for {{date}}",
      body: "{{summary}}\n\n{{lines}}\n\n{{link}}",
    },
  };
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function text(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

export function readEmailTemplates(value: unknown): EmailTemplates {
  const row = record(value);
  const defaults = defaultEmailTemplates();
  const next = defaultEmailTemplates();
  for (const id of emailTemplateIds) {
    const item = record(row[id]);
    const subject = text(item.subject, 200);
    const body = text(item.body, 4000);
    next[id] = {
      subject: subject || defaults[id].subject,
      body: body || defaults[id].body,
    };
  }
  return next;
}

export function fillTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (match, key: string) => {
    const value = values[key.toLowerCase()];
    return value === undefined ? match : value;
  });
}

const emailTokenLabels: Record<string, string> = {
  client_name: "Client's name",
  firm_name: "Firm name",
  portal_link: "Portal link",
  item: "Document name",
  reason: "What to fix",
  year: "Tax year",
  entity: "Return",
  link: "Desk link",
  author: "Coworker's name",
  message: "Their message",
  due: "Due date",
  date: "Today's date",
  summary: "Summary",
  lines: "The list",
  place: "Federal or state",
  action: "What they did",
};

const emailTokenKeys: Record<string, string> = Object.fromEntries(Object.entries(emailTokenLabels).map(([key, label]) => [label, key]));

export function toDisplay(source: string): string {
  return source.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (match, key: string) => {
    const label = emailTokenLabels[key.toLowerCase()];
    return label ? `[${label}]` : match;
  });
}

export function toStored(source: string): string {
  return source.replace(/\[([^\]]+)\]/g, (match, label: string) => {
    const key = emailTokenKeys[label];
    return key ? `{{${key}}}` : match;
  });
}

export function emailTokenList(source: string): { key: string; label: string }[] {
  const seen = new Set<string>();
  const list: { key: string; label: string }[] = [];
  for (const match of source.matchAll(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi)) {
    const key = match[1].toLowerCase();
    if (seen.has(key)) continue;
    const label = emailTokenLabels[key];
    if (!label) continue;
    seen.add(key);
    list.push({ key, label });
  }
  return list;
}

const reservedResendVariables = new Set(["FIRST_NAME", "LAST_NAME", "EMAIL", "UNSUBSCRIBE_URL", "CONTACT", "THIS"]);

export type ResendVariable = { key: string; type: "string"; fallbackValue: string };

export function resendMarkup(source: string): { text: string; variables: ResendVariable[] } {
  const variables: ResendVariable[] = [];
  const text = source.replace(/\{\{\{?\s*([A-Za-z0-9_]+)\s*\}?\}\}/g, (_match, raw: string) => {
    const key = raw.toUpperCase();
    if (!variables.some((item) => item.key === key)) variables.push({ key, type: "string", fallbackValue: "" });
    return `{{{${key}}}}`;
  });
  return { text, variables };
}

export function reservedResendVariable(variables: ResendVariable[]): string | null {
  const reserved = variables.find((item) => reservedResendVariables.has(item.key));
  if (!reserved) return null;
  return `${reserved.key} is reserved by Resend. Use another token.`;
}

export function resendHtml(source: string): string {
  return `<div>${resendMarkup(source).text.split(/(\{\{\{[A-Z0-9_]+\}\}\})/g).map((part) => (
    part.startsWith("{{{") ? part : part.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\n", "<br>")
  )).join("")}</div>`;
}

const templatePackPrefix = "resend-template:";

export function packTemplateSend(input: { template: EmailTemplateId; variables: Record<string, string>; text: string }): string {
  return `${templatePackPrefix}${JSON.stringify(input)}`;
}

export function unpackTemplateSend(body: string): { template: EmailTemplateId; variables: Record<string, string>; text: string } | null {
  if (!body.startsWith(templatePackPrefix)) return null;
  try {
    const parsed = JSON.parse(body.slice(templatePackPrefix.length)) as { template?: unknown; variables?: unknown; text?: unknown };
    if (typeof parsed.template !== "string" || !isEmailTemplateId(parsed.template) || typeof parsed.text !== "string") return null;
    const variables: Record<string, string> = {};
    if (parsed.variables && typeof parsed.variables === "object" && !Array.isArray(parsed.variables)) {
      for (const [key, value] of Object.entries(parsed.variables)) {
        if (typeof value === "string") variables[key] = value;
      }
    }
    return { template: parsed.template, variables, text: parsed.text };
  } catch {
    return null;
  }
}

export function isEmailTemplateId(value: string): value is EmailTemplateId {
  return emailTemplateIds.some((id) => id === value);
}
