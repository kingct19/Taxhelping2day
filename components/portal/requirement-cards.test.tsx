import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RequirementCards } from "@/components/portal/requirement-cards";
import type { RequirementCardModel } from "@/lib/client-home";

function card(overrides: Partial<RequirementCardModel> = {}): RequirementCardModel {
  return {
    id: "w2",
    title: "W-2s",
    detail: "Every wage statement you received.",
    status: "needed",
    required: true,
    correction: null,
    files: [],
    kind: "w2",
    upload: { kind: "w2", title: "W-2s", returnId: "return-1" },
    respond: null,
    allowUnavailable: false,
    anchors: [],
    ...overrides,
  };
}

describe("RequirementCards", () => {
  it("shows an empty state", () => {
    render(<RequirementCards cards={[]} />);
    expect(screen.getByText("No documents yet")).toBeInTheDocument();
  });

  it("shows an upload field on a needed card", () => {
    render(<RequirementCards cards={[card()]} />);
    expect(screen.getByText("W-2s")).toBeInTheDocument();
    expect(screen.getByText("Needed")).toBeInTheDocument();
    expect(screen.getByText("Choose files")).toBeInTheDocument();
  });

  it("shows a correction note", () => {
    render(<RequirementCards cards={[card({ status: "correction", correction: "The scan is cut off." })]} />);
    expect(screen.getByText("Correction requested: The scan is cut off.")).toBeInTheDocument();
  });

  it("hides the upload when the return is read only", () => {
    render(<RequirementCards cards={[card()]} readOnly />);
    expect(screen.queryByText("Choose files")).not.toBeInTheDocument();
  });
});
