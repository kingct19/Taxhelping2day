import { describe, expect, it } from "vitest";
import { greetingAt } from "@/lib/greeting";

describe("greetingAt", () => {
  it("uses Central time, not the server clock", () => {
    expect(greetingAt(new Date("2026-12-14T15:00:00Z"))).toBe("Good morning");
    expect(greetingAt(new Date("2026-12-14T19:00:00Z"))).toBe("Good afternoon");
    expect(greetingAt(new Date("2026-12-15T02:00:00Z"))).toBe("Good evening");
    expect(greetingAt(new Date("2026-07-14T16:30:00Z"))).toBe("Good morning");
  });
});
