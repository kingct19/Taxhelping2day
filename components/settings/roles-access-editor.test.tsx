import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { noStaffAccess } from "@/lib/access";
import { RolesAccessEditor, type StaffAccessPerson } from "@/components/settings/roles-access-editor";

const actions = vi.hoisted(() => ({
  saveStaffAccessAction: vi.fn(async () => ({ error: null as string | null })),
  saveDefaultStaffAccessAction: vi.fn(async () => ({ error: null as string | null })),
}));

vi.mock("@/lib/access-actions", () => actions);

const people: StaffAccessPerson[] = [
  { id: "o1", name: "Olive Owner", email: "olive@example.com", staffRank: "owner", access: noStaffAccess() },
  { id: "s1", name: "Sam Staff", email: "sam@example.com", staffRank: "staff", access: noStaffAccess() },
];

function switchNamed(name: string) {
  return screen.getByRole("switch", { name });
}

describe("RolesAccessEditor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("locks the fixed role permissions and leaves the Staff defaults editable", () => {
    render(<RolesAccessEditor people={people} defaults={noStaffAccess()} />);
    expect(switchNamed("Practice settings for Staff").getAttribute("aria-disabled")).toBe("true");
    expect(switchNamed("Integrations for Admin").getAttribute("aria-disabled")).toBe("true");
    expect(switchNamed("Documents for new Staff").getAttribute("aria-disabled")).not.toBe("true");
    expect(screen.getByText("Owner · Full access")).toBeTruthy();
    expect(screen.queryByRole("switch", { name: /for Olive Owner/ })).toBeNull();
  });

  it("saves a teammate's switch and the new-Staff default with one button", async () => {
    const user = userEvent.setup();
    render(<RolesAccessEditor people={people} defaults={noStaffAccess()} />);
    const save = screen.getByRole("button", { name: "Save access" });
    expect(save).toHaveProperty("disabled", true);

    await user.click(switchNamed("Documents for Sam Staff"));
    await user.click(switchNamed("Billing for new Staff"));
    expect(screen.getByText("2 unsaved changes")).toBeTruthy();
    await user.click(save);

    await waitFor(() => expect(screen.getByText("Saved. Staff see only the areas turned on for them.")).toBeTruthy());
    expect(actions.saveStaffAccessAction).toHaveBeenCalledWith({ id: "s1", access: { ...noStaffAccess(), documents: true } });
    expect(actions.saveDefaultStaffAccessAction).toHaveBeenCalledWith({ ...noStaffAccess(), billing: true });
  });

  it("shows the server's refusal", async () => {
    actions.saveStaffAccessAction.mockResolvedValueOnce({ error: "Only an owner or admin can change Staff access." });
    const user = userEvent.setup();
    render(<RolesAccessEditor people={people} defaults={noStaffAccess()} />);
    await user.click(switchNamed("Intake details for Sam Staff"));
    await user.click(screen.getByRole("button", { name: "Save access" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Only an owner or admin can change Staff access.");
  });
});
