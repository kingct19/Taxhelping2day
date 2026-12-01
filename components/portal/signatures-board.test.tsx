import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SignaturesBoard } from "@/components/portal/signatures-board";
import type { SignatureSections } from "@/lib/portal-signatures";
import type { Profile, SignatureRecord } from "@/lib/types";

const profile: Profile = {
  id: "profile-1",
  email: "ada@example.com",
  role: "client",
  staffRank: "staff",
  staffStatus: "active",
  name: "Ada Client",
  phone: "",
  address: "1 Main St",
  city: "Hamilton",
  state: "TX",
  zip: "76531",
  taxpayerType: "individual",
  taxIdLast4: "1234",
  spouseName: "",
  taxYears: "2024",
  createdAt: "2026-01-01T00:00:00.000Z",
  starred: false,
  snoozedUntil: null,
  avatarPath: null,
  portalAcceptedAt: null,
};

const engagement: SignatureRecord = {
  id: "sig-1",
  profileId: "profile-1",
  kind: "engagement",
  signedAt: "2026-03-02",
  ip: "",
  userAgent: "",
};

function sections(overrides: Partial<SignatureSections> = {}): SignatureSections {
  return {
    awaitingLetter: false,
    awaitingEfile: false,
    awaitingPoa: false,
    ready: false,
    preparing: false,
    completed: false,
    empty: false,
    ...overrides,
  };
}

function renderBoard(overrides: Partial<Parameters<typeof SignaturesBoard>[0]> = {}) {
  return render(
    <SignaturesBoard
      sections={sections({ empty: true })}
      openLetter={null}
      finishedLetter={null}
      engagement={null}
      efile={null}
      readyPoa={false}
      profile={profile}
      openPackets={[]}
      signedAuthorizations={[]}
      doneFiles={[]}
      poa={null}
      {...overrides}
    />,
  );
}

describe("SignaturesBoard", () => {
  it("shows the empty state when nothing is waiting", () => {
    renderBoard();
    expect(screen.getByRole("heading", { name: "Signatures" })).toBeInTheDocument();
    expect(screen.getByText("Nothing to sign yet")).toBeInTheDocument();
  });

  it("shows a letter that is ready to sign", () => {
    renderBoard({
      sections: sections({ ready: true }),
      openLetter: {
        status: "sent",
        title: "Engagement letter for Ada Client's 2024 individual return",
        href: "https://docuseal.com/s/example",
        sentAt: "2026-03-01",
        openedAt: null,
        signedAt: null,
      },
    });
    expect(screen.getByRole("heading", { name: "Ready to sign" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Review and sign" })).toHaveAttribute("href", "https://docuseal.com/s/example");
  });

  it("shows what is still awaiting preparation", () => {
    renderBoard({
      sections: sections({ preparing: true, awaitingLetter: true, awaitingEfile: true, awaitingPoa: true }),
    });
    expect(screen.getByRole("heading", { name: "Awaiting preparation" })).toBeInTheDocument();
    expect(screen.getByText(/The firm prepares your engagement letter/)).toBeInTheDocument();
    expect(screen.getByText(/The finished return shows here to sign/)).toBeInTheDocument();
    expect(screen.getByText(/Form 2848 needs your name/)).toBeInTheDocument();
  });

  it("links the signed engagement letter from the completed section", () => {
    renderBoard({
      sections: sections({ completed: true }),
      engagement,
    });
    expect(screen.getByRole("heading", { name: "Completed" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Download signed engagement letter · Mar 2, 2026/ })).toHaveAttribute("href", "/files/signatures/sig-1");
  });
});
