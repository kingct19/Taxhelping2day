import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ClientInbox } from "@/components/portal/client-inbox";
import { postMessage } from "@/lib/actions";
import type { Message } from "@/lib/types";
import { navState } from "@/test/nav";

function staffMessage(body: string): Message {
  return {
    id: "message-1",
    profileId: "profile-1",
    authorId: "staff-1",
    authorRole: "staff",
    body,
    kind: "message",
    createdAt: "2026-03-02T15:00:00.000Z",
    conversationId: null,
    delivery: "sent",
    attachments: [],
  };
}

function renderInbox(messages: Message[]) {
  return render(
    <ClientInbox
      preparerName="Sam Reviewer"
      preparerEmail="sam@example.com"
      preparerAvatar={null}
      firmName="TaxHelping2Day"
      selfName="Ada Client"
      selfAvatar={null}
      messages={messages}
      unread={0}
      reply={null}
    />,
  );
}

describe("ClientInbox", () => {
  it("shows an empty thread", () => {
    renderInbox([]);
    expect(screen.getByText("No messages yet", { selector: ".text-2xl" })).toBeInTheDocument();
  });

  it("shows a message from the firm", () => {
    renderInbox([staffMessage("Please send the W-2.")]);
    expect(screen.getAllByText("Please send the W-2.")).toHaveLength(2);
  });

  it("rejects an attachment over 15 MB", async () => {
    const user = userEvent.setup();
    renderInbox([]);
    const file = new File(["x"], "big.pdf", { type: "application/pdf" });
    Object.defineProperty(file, "size", { value: 15 * 1024 * 1024 + 1 });
    await user.upload(screen.getByLabelText("Attach files"), file);
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Each file must be 15 MB or smaller.");
    expect(postMessage).not.toHaveBeenCalled();
  });

  it("sends a message and clears the composer", async () => {
    const user = userEvent.setup();
    vi.mocked(postMessage).mockResolvedValue(undefined);
    renderInbox([]);
    const composer = screen.getByPlaceholderText("Write a reply…");
    await user.type(composer, "The W-2 is uploaded.");
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(postMessage).toHaveBeenCalledOnce();
    const sent = vi.mocked(postMessage).mock.calls[0]?.[0];
    expect(sent).toBeInstanceOf(FormData);
    expect(sent?.get("body")).toBe("The W-2 is uploaded.");
    expect(composer).toHaveValue("");
    expect(navState.refresh).toHaveBeenCalled();
  });
});
