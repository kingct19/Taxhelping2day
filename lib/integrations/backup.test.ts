import { describe, expect, it } from "vitest";
import { backupShouldRun, backupSlot, centralDate } from "@/lib/integrations/backup";

describe("backup schedule", () => {
  it("runs every night and adds a noon copy from January 15", () => {
    const before = new Date("2026-01-14T18:00:00.000Z");
    const opening = new Date("2026-01-15T18:00:00.000Z");
    expect(centralDate(before).stamp).toBe("2026-01-14");
    expect(backupShouldRun(before, "night")).toBe(true);
    expect(backupShouldRun(before, "noon")).toBe(false);
    expect(backupShouldRun(opening, "noon")).toBe(true);
    expect(backupSlot("noon")).toBe("noon");
    expect(backupSlot("later")).toBeNull();
  });
});
