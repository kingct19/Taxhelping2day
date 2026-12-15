import { describe, expect, it } from "vitest";
import { defaultEmailTemplates, emailTemplateFields, emailTemplateIds, emailTokenList, fillTemplate, readEmailTemplates, resendHtml, resendMarkup, reservedResendVariable, toDisplay, toStored } from "@/lib/email-templates";
import { formatFrom, parseFromHeader, readResendConfig } from "@/lib/integrations/resend";

describe("email templates", () => {
  it("keeps a saved subject and fills a missing body from the default", () => {
    const templates = readEmailTemplates({ reminder: { subject: "Please send {{item}}" } });
    expect(templates.reminder.subject).toBe("Please send {{item}}");
    expect(templates.reminder.body).toContain("{{portal_link}}");
    expect(templates.assigned.subject).toContain("{{entity}}");
  });

  it("shows blanks as words and stores them back as tokens", () => {
    expect(toDisplay("Hello {{client_name}}")).toBe("Hello [Client's name]");
    expect(toStored("Hello [Client's name]")).toBe("Hello {{client_name}}");
    const templates = defaultEmailTemplates();
    for (const id of emailTemplateIds) {
      expect(toStored(toDisplay(templates[id].subject))).toBe(templates[id].subject);
      expect(toStored(toDisplay(templates[id].body))).toBe(templates[id].body);
    }
  });

  it("replaces tokens and leaves unknown ones visible", () => {
    const text = fillTemplate("Hello {{client_name}} {{missing}}", { client_name: "Ivy Brooks" });
    expect(text).toBe("Hello Ivy Brooks {{missing}}");
  });

  it("turns desk tokens into Resend variables", () => {
    const markup = resendMarkup("Hello {{client_name}}");
    expect(markup.text).toBe("Hello {{{CLIENT_NAME}}}");
    expect(markup.variables.map((item) => item.key)).toEqual(["CLIENT_NAME"]);
    expect(resendHtml("Hi <there>")).toBe("<div>Hi &lt;there&gt;</div>");
    expect(reservedResendVariable([{ key: "EMAIL", type: "string", fallbackValue: "" }])).toBe("EMAIL is reserved by Resend. Use another token.");
  });

  it("formats the from line and reads it back", () => {
    expect(formatFrom({ fromName: "TaxHelping2Day", fromEmail: "hello@taxhelping2day.com" })).toBe("TaxHelping2Day <hello@taxhelping2day.com>");
    expect(parseFromHeader("TaxHelping2Day <hello@taxhelping2day.com>")).toEqual({
      fromName: "TaxHelping2Day",
      fromEmail: "hello@taxhelping2day.com",
    });
    expect(readResendConfig({ fromName: "Desk", fromEmail: "not-an-email", templates: {} }).fromEmail).toBe("");
  });
});

describe("each default template", () => {
  const templates = defaultEmailTemplates();

  it("appears in settings", () => {
    expect(emailTemplateFields.map((field) => field.id).sort()).toEqual([...emailTemplateIds].sort());
  });

  it.each(emailTemplateFields)("$id fills every token and names it for editors", (field) => {
    const source = `${templates[field.id].subject}\n${templates[field.id].body}`;
    const declared = [...field.tokens.matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1]);
    const used = new Set([...source.matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1]));
    expect(fillTemplate(source, Object.fromEntries(declared.map((token) => [token, "x"])))).not.toMatch(/\{\{/);
    expect(emailTokenList(source)).toHaveLength(used.size);
    expect(reservedResendVariable(resendMarkup(source).variables)).toBeNull();
  });
});
