import { Resend } from "resend";
import { emailTemplateFields, fillTemplate, readEmailTemplates, resendHtml, resendMarkup, reservedResendVariable, type EmailTemplateId, type EmailTemplates } from "@/lib/email-templates";
import { resendAccess } from "@/lib/integrations/resend-auth";
import { getIntegrations } from "@/lib/integrations/repository";
import { firm } from "@/lib/firm";
import { reportError } from "@/lib/monitoring";

export type ResendConfig = {
  fromName: string;
  fromEmail: string;
  templates: EmailTemplates;
  published: boolean;
};

export type ResendDomainStatus = "pending" | "verified" | "failed" | "not_started" | "partially_verified" | "partially_failed";

export type ResendDomain = { name: string; status: ResendDomainStatus };

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

export function isMailbox(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function readResendConfig(value: unknown): ResendConfig {
  const row = record(value);
  const fromName = typeof row.fromName === "string" ? row.fromName.trim().slice(0, 80) : "";
  const fromEmail = typeof row.fromEmail === "string" ? row.fromEmail.trim() : "";
  return {
    fromName,
    fromEmail: isMailbox(fromEmail) ? fromEmail : "",
    templates: readEmailTemplates(row.templates),
    published: row.published === true,
  };
}

export function formatFrom(config: { fromName: string; fromEmail: string }): string {
  const name = config.fromName.replace(/[<>"]/g, "").trim();
  if (!name) return config.fromEmail;
  return `${name} <${config.fromEmail}>`;
}

export function parseFromHeader(value: string): { fromName: string; fromEmail: string } {
  const match = value.match(/^(.*)<([^>]+)>\s*$/);
  if (!match) return { fromName: "", fromEmail: value.trim() };
  return {
    fromName: match[1].trim().replace(/^"|"$/g, ""),
    fromEmail: match[2].trim(),
  };
}

export function deskTemplateAlias(id: EmailTemplateId): string {
  return `desk-${id}`;
}

const domainStatuses: ResendDomainStatus[] = ["pending", "verified", "failed", "not_started", "partially_verified", "partially_failed"];

function domainStatus(value: string): ResendDomainStatus {
  return domainStatuses.find((status) => status === value) ?? "pending";
}

export async function listResendDomains(apiKey: string): Promise<ResendDomain[]> {
  const result = await new Resend(apiKey).domains.list();
  if (result.error || !result.data) return [];
  return result.data.data.map((domain) => ({ name: domain.name, status: domainStatus(domain.status) }));
}

let nextResendCall = 0;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function takeSlot(): Promise<void> {
  const now = Date.now();
  const at = Math.max(now, nextResendCall);
  nextResendCall = at + 200;
  if (at > now) await wait(at - now);
}

async function paced<T extends { error: { message: string; name: string } | null }>(run: () => PromiseLike<T>): Promise<T> {
  let result = await runAfterSlot(run);
  for (let attempt = 0; result.error?.name === "rate_limit_exceeded" && attempt < 3; attempt += 1) {
    await wait(1100);
    result = await runAfterSlot(run);
  }
  return result;
}

async function runAfterSlot<T>(run: () => PromiseLike<T>): Promise<T> {
  await takeSlot();
  return await run();
}

export async function publishDeskTemplates(apiKey: string, from: string, templates: EmailTemplates): Promise<void> {
  const client = new Resend(apiKey);
  for (const field of emailTemplateFields) {
    const template = templates[field.id];
    const subject = resendMarkup(template.subject);
    const body = resendMarkup(template.body);
    const variables = [...subject.variables];
    for (const variable of body.variables) {
      if (!variables.some((item) => item.key === variable.key)) variables.push(variable);
    }
    const reserved = reservedResendVariable(variables);
    if (reserved) throw new Error(reserved);
    const payload = {
      name: field.label,
      from,
      subject: subject.text,
      text: body.text,
      html: resendHtml(template.body),
      variables,
    };
    const alias = deskTemplateAlias(field.id);
    const existing = await paced(() => client.templates.get(alias));
    if (existing.data) {
      const updated = await paced(() => client.templates.update(existing.data.id, payload));
      if (updated.error) throw new Error(templateError(updated.error.message, updated.error.name));
      const published = await paced(() => client.templates.publish(existing.data.id));
      if (published.error) throw new Error(templateError(published.error.message, published.error.name));
      continue;
    }
    if (existing.error && existing.error.name !== "not_found") throw new Error(templateError(existing.error.message, existing.error.name));
    const created = await paced(() => client.templates.create({ ...payload, alias }));
    if (created.error || !created.data) throw new Error(templateError(created.error?.message ?? "Resend could not save that email.", created.error?.name ?? "application_error"));
    const published = await paced(() => client.templates.publish(created.data.id));
    if (published.error) throw new Error(templateError(published.error.message, published.error.name));
  }
}

function templateError(message: string, name: string): string {
  if (name === "restricted_api_key") return "Resend did not allow the email wording to be saved. Connect again.";
  if (name === "rate_limit_exceeded") return "Resend is busy. Wait a moment and save again.";
  return message;
}

async function savedConfig(): Promise<ResendConfig | null> {
  try {
    const connection = await getIntegrations().readConnection("resend");
    if (!connection?.token && !connection?.refresh) return null;
    const config = readResendConfig(connection.config);
    if (!config.fromEmail) return null;
    return config;
  } catch (error) {
    console.error(error);
    return null;
  }
}

function envSender(): { apiKey: string; from: string } | null {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return null;
  return { apiKey, from };
}

export async function firmSender(): Promise<{ apiKey: string; from: string } | null> {
  try {
    const connection = await getIntegrations().readConnection("resend");
    if (connection?.token || connection?.refresh) {
      const config = readResendConfig(connection.config);
      if (config.fromEmail) return { apiKey: await resendAccess(), from: formatFrom(config) };
    }
  } catch (error) {
    reportError("Resend connection failed; using RESEND_API_KEY", error);
  }
  return envSender();
}

export async function firmEmailReady(): Promise<boolean> {
  return Boolean(await firmSender());
}

export async function loadEmailTemplates(): Promise<EmailTemplates> {
  const saved = await savedConfig();
  return saved?.templates ?? readEmailTemplates(null);
}

export async function renderFirmEmail(id: EmailTemplateId, values: Record<string, string>): Promise<{ subject: string; body: string }> {
  const templates = await loadEmailTemplates();
  return {
    subject: fillTemplate(templates[id].subject, values).slice(0, 200),
    body: fillTemplate(templates[id].body, values).slice(0, 4000),
  };
}

export async function sendFirmEmail(input: {
  to: string;
  subject: string;
  text: string;
  idempotencyKey?: string;
  templateId?: EmailTemplateId;
  variables?: Record<string, string>;
}): Promise<{ error: string | null }> {
  const sender = await firmSender();
  if (!sender) return { error: "Connect Resend under Integrations." };
  const saved = await savedConfig();
  const options = input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : undefined;
  if (input.templateId && saved?.published) {
    const source = saved.templates[input.templateId];
    const markup = resendMarkup(`${source.subject}\n${source.body}`);
    const variables = Object.fromEntries(markup.variables.map((item) => [item.key, (input.variables?.[item.key.toLowerCase()] ?? "").slice(0, 2000)]));
    const templated = await new Resend(sender.apiKey).emails.send({
      from: sender.from,
      to: input.to,
      replyTo: firm.email,
      subject: input.subject,
      template: { id: deskTemplateAlias(input.templateId), variables },
    }, options);
    if (!templated.error) return { error: null };
    if (templated.error.name !== "not_found") return { error: templated.error.message };
  }
  const result = await new Resend(sender.apiKey).emails.send(
    { from: sender.from, to: input.to, replyTo: firm.email, subject: input.subject, text: input.text },
    options,
  );
  if (result.error) return { error: result.error.message };
  return { error: null };
}
