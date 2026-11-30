import { describe, expect, it } from "vitest";
import { clientMayCancel, stages, type Stage } from "@/lib/return-workflow";

describe("clientMayCancel", () => {
  it("allows a cancel through documents and blocks it from preparation on", () => {
    const allowed = new Set<Stage>(["lead", "onboarding", "documents"]);
    for (const stage of Object.keys(stages) as Stage[]) {
      expect(clientMayCancel(stage)).toBe(allowed.has(stage));
    }
  });
});
