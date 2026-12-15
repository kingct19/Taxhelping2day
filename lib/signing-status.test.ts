import { describe, expect, it } from "vitest";
import { signingStatusLabel } from "@/lib/signing-status";

describe("signingStatusLabel", () => {
  it("turns DocuSeal statuses into plain words", () => {
    expect(signingStatusLabel("completed")).toBe("Signed");
    expect(signingStatusLabel("finishing")).toBe("Saving the signed copy");
    expect(signingStatusLabel("some_new_state")).toBe("Some new state");
    expect(signingStatusLabel(null)).toBe("Not sent");
  });
});
