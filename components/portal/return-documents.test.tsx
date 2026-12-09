import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ReturnDocuments } from "@/components/portal/return-documents";
import { clientProgress } from "@/lib/client-home";
import type { ReturnWorker } from "@/components/portal/return-worker";

const worker: ReturnWorker = {
  id: "staff-1",
  name: "Sam Reviewer",
  email: "sam@example.com",
  avatarPath: null,
  phoneHref: "tel:+12545550100",
  assigned: true,
};

const panels = {
  need: <p>Need panel</p>,
  review: <p>Review panel</p>,
  complete: <p>Complete panel</p>,
};

describe("ReturnDocuments", () => {
  it("opens on the default tab and switches among the three document tabs", async () => {
    const user = userEvent.setup();
    render(
      <ReturnDocuments
        returnId="return-1"
        defaultTab="need"
        heading="2024 · Individual · Form 1040"
        stage="upload_documents"
        progress={clientProgress({ returnStage: "documents", filings: [], season: "documents", invoiceStatus: null })}
        summary="2 files still need to be sent."
        worker={worker}
        cancel={null}
        counts={{ need: 2, review: 1, complete: 3 }}
        panels={panels}
      />,
    );
    expect(screen.getByText("Need panel")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Under review/ }));
    expect(await screen.findByText("Review panel")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Complete/ }));
    expect(await screen.findByText("Complete panel")).toBeInTheDocument();
  });

  it("shows the canceled body instead of the tabs", () => {
    render(
      <ReturnDocuments
        returnId="return-1"
        defaultTab="need"
        heading="2024 · Individual · Form 1040"
        canceled
        stage="getting_started"
        progress={clientProgress({ returnStage: "canceled", filings: [], season: null, invoiceStatus: null })}
        summary=""
        worker={worker}
        cancel={null}
        counts={{ need: 0, review: 0, complete: 0 }}
        panels={panels}
      />,
    );
    expect(screen.getByText(/You cancelled this return/)).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Need files/ })).not.toBeInTheDocument();
  });

  it("shows the intake forms instead of the file list while intake is open", () => {
    render(
      <ReturnDocuments
        returnId="return-1"
        defaultTab="need"
        heading="2026 · Individual · Form 1040"
        stage="sign_agreement"
        progress={clientProgress({ returnStage: "documents", filings: [], season: "letter", invoiceStatus: null })}
        summary="6 files still need to be sent."
        worker={worker}
        cancel={null}
        counts={{ need: 6, review: 0, complete: 0 }}
        panels={panels}
        intake={<p>Sign the engagement letter</p>}
      />,
    );
    expect(screen.getByText("Sign the engagement letter")).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Need files/ })).not.toBeInTheDocument();
    expect(screen.queryByText("6 files still need to be sent.")).not.toBeInTheDocument();
  });
});
