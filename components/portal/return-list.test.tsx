import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ReturnList, type PortalReturnItem } from "@/components/portal/return-list";
import type { ReturnWorker } from "@/components/portal/return-worker";

const worker: ReturnWorker = {
  id: "firm",
  name: "Laura Wallace, EA",
  email: "taxhelping2day@gmail.com",
  avatarPath: null,
  phoneHref: "tel:+12547849272",
  assigned: false,
};

function item(overrides: Partial<PortalReturnItem> = {}): PortalReturnItem {
  return {
    id: "return-1",
    title: "2024 Individual",
    form: "1040",
    need: 2,
    review: 1,
    complete: 3,
    worker,
    ...overrides,
  };
}

describe("ReturnList", () => {
  it("marks the selected return and describes each status", () => {
    render(
      <ReturnList
        selectedId="return-1"
        items={[item(), item({ id: "return-2", title: "2023 Individual", canceled: true, need: 0, review: 0, complete: 0 })]}
      />,
    );
    const selected = screen.getByRole("link", { name: /2024 Individual/ });
    expect(selected.className).toContain("bg-secondary");
    expect(selected).toHaveTextContent("2 need files · 1 under review · 3 complete");
    expect(screen.getByRole("link", { name: /2023 Individual/ })).toHaveTextContent("Canceled");
  });

  it("says intake forms while that return still needs signatures", () => {
    render(<ReturnList selectedId="return-1" items={[item({ intake: true, need: 6 })]} />);
    expect(screen.getByRole("link", { name: /2024 Individual/ })).toHaveTextContent("Intake forms");
    expect(screen.queryByText(/need files/)).not.toBeInTheDocument();
  });
});
