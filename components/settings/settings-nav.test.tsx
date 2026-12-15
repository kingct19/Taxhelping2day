import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SettingsNav } from "@/components/settings/settings-nav";

vi.mock("next/navigation", () => ({ usePathname: () => "/settings/profile" }));

describe("SettingsNav", () => {
  it("shows Staff only their personal pages", () => {
    render(<SettingsNav full={false} />);
    const links = screen.getAllByRole("link").map((link) => link.textContent);
    expect(links).toEqual(["Profile", "Notifications"]);
  });

  it("shows owners and admins every settings page", () => {
    render(<SettingsNav full />);
    for (const label of ["General", "Teammates", "Security", "Integrations", "Automations", "Price book", "Profile"]) {
      expect(screen.getByRole("link", { name: label })).toBeTruthy();
    }
  });
});
