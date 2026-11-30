import { render, screen } from "@testing-library/react";
import { FileTextIcon, HouseIcon } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { PortalRail } from "@/components/portal/portal-rail";
import { navState } from "@/test/nav";

vi.mock("@/hooks/use-media-query", () => ({
  useMediaQuery: () => true,
}));

describe("PortalRail", () => {
  it("marks the current route and shows an unread badge", () => {
    navState.pathname = "/portal/documents";
    render(
      <PortalRail
        items={[
          { href: "/portal", label: "Home", icon: HouseIcon },
          { href: "/portal/documents", label: "Returns", icon: FileTextIcon, badge: 4 },
        ]}
        account={{ id: "profile-1", name: "Ada Client", email: "ada@example.com", avatarPath: null }}
        search={[]}
        helpEmail="help@example.com"
      />,
    );
    expect(screen.getByRole("link", { name: /^Returns/ })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByText("Client portal")).toBeInTheDocument();
  });
});
