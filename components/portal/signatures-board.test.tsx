import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { SignaturesBoard } from "@/components/portal/signatures-board";

describe("SignaturesBoard", () => {
  it("shows the empty state when nothing is signed", () => {
    render(<SignaturesBoard documents={[]} returns={[]} />);
    expect(screen.getByRole("heading", { name: "Documents" })).toBeInTheDocument();
    expect(screen.getByText("No signed forms yet")).toBeInTheDocument();
  });

  it("shows a signed form with its preview and download", () => {
    render(
      <SignaturesBoard
        documents={[
          {
            id: "packet-1-0",
            returnId: "return-1",
            title: "Engagement letter",
            detail: "2026 test client · Signed Apr 2, 2026",
            href: "/files/packets/packet-1/0",
            external: false,
            action: "download",
            phase: "signed",
            preview: "https://docuseal.com/preview.png",
            signedAt: "2026-04-02T12:00:00.000Z",
          },
        ]}
        returns={[{ id: "return-1", label: "2026 test client" }]}
      />,
    );
    expect(screen.getByRole("img", { name: "Preview of Engagement letter" })).toHaveAttribute("src", "https://docuseal.com/preview.png");
    expect(screen.getByRole("button", { name: "Download" })).toHaveAttribute("href", "/files/packets/packet-1/0");
    expect(screen.queryByRole("heading", { name: "Ready to sign" })).not.toBeInTheDocument();
  });

  it("filters the signed forms to one return", async () => {
    const user = userEvent.setup();
    render(
      <SignaturesBoard
        returns={[
          { id: "return-2026", label: "2026 test client" },
          { id: "return-2025", label: "2025 test client" },
          { id: "return-2024", label: "2024 test client" },
        ]}
        documents={[
          { id: "a", returnId: "return-2026", title: "Engagement letter", detail: "Needs your signature", href: "https://docuseal.com/s/a", external: true, action: "sign", phase: "sent", preview: null, signedAt: null },
          { id: "b", returnId: "return-2025", title: "Form 8879 · Taxpayer", detail: "2025 test client", href: null, external: false, action: null, phase: "signed", preview: null, signedAt: "2025-12-01" },
        ]}
      />,
    );
    expect(screen.getByRole("heading", { name: "Folders" })).toBeInTheDocument();
    expect(screen.getByText("Engagement letter")).toBeInTheDocument();
    expect(screen.queryByText("Form 8879 · Taxpayer")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /2025 test client/ }));
    expect(screen.getByText("Form 8879 · Taxpayer")).toBeInTheDocument();
    expect(screen.queryByText("Engagement letter")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /2024 test client/ }));
    expect(screen.getByText("Nothing for this return yet.")).toBeInTheDocument();
  });
});
