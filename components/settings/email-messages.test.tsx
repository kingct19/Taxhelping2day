import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { EmailMessages } from "@/components/settings/email-messages";
import { defaultEmailTemplates } from "@/lib/email-templates";

describe("saved replies", () => {
  it("opens the chosen email beside the list", async () => {
    render(<EmailMessages owner templates={defaultEmailTemplates()} />);
    expect(screen.getByRole("heading", { name: "Reminder to send a document" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Subject line" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Morning summary" }));
    expect(screen.getByRole("heading", { name: "Morning summary" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Morning summary" })).toHaveAttribute("aria-current", "true");
  });
});
