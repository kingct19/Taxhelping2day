import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { EmailMessage } from "@/components/settings/email-message";
import { defaultEmailTemplates, emailTemplateFields, emailTokenList } from "@/lib/email-templates";

describe("email message editor", () => {
  it("shows a sample email and inserts a blank as words", async () => {
    const templates = defaultEmailTemplates();
    const field = emailTemplateFields.find((item) => item.id === "reminder");
    if (!field) throw new Error("Missing reminder.");
    render(
      <EmailMessage
        id="reminder"
        subject={templates.reminder.subject}
        body={templates.reminder.body}
        tokens={emailTokenList(field.tokens)}
      />,
    );
    expect(screen.getByRole("textbox", { name: "Message" }).textContent).toContain("Portal link");
    await userEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(screen.getByText(/a link to their portal/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Compose" }));
    const adders = screen.getAllByRole("button", { name: "Add variable" });
    await userEvent.click(adders[1]);
    await userEvent.click(screen.getByRole("button", { name: "Document name" }));
    const stored = document.querySelector("input[name='body_reminder']");
    if (!(stored instanceof HTMLInputElement)) throw new Error("Missing stored message.");
    expect(stored.value).toContain("{{item}}");
    expect(stored.value).toContain("{{portal_link}}");
  });
});
