import { describe, expect, it } from "vitest";
import { assignmentsError, autoSignForDocuments, defaultAssignments, parseAssignments, signsAutomatically } from "@/lib/assignments";
import { firm } from "@/lib/firm";

describe("practice assignments", () => {
  it("starts with the firm signer", () => {
    expect(defaultAssignments()).toMatchObject({ signerName: firm.representative, signerEmail: firm.email, preparerId: null, reviewerId: null, autoSign: [] });
  });

  it("accepts another email and rejects a missing one", () => {
    const teammate = "11111111-1111-4111-8111-111111111111";
    const saved = parseAssignments({
      signerName: "Avery Cole",
      signerEmail: "Avery@Example.com",
      preparerId: teammate,
      reviewerId: null,
      autoSign: ["engagement", "payment", "made-up", "22222222-2222-4222-8222-222222222222"],
    });
    expect(saved?.signerEmail).toBe("avery@example.com");
    expect(saved?.preparerId).toBe(teammate);
    expect(saved?.autoSign).toEqual(["engagement", "22222222-2222-4222-8222-222222222222"]);
    expect(parseAssignments({ signerName: "Avery", signerEmail: "not-an-email" })).toBeNull();
    expect(assignmentsError({ signerName: "Avery Cole", signerEmail: "avery@example.com", preparerId: teammate, reviewerId: null, autoSign: [] }, [])).toBe("Choose a teammate to prepare new files.");
    expect(assignmentsError({ signerName: "Avery Cole", signerEmail: "avery@example.com", preparerId: null, reviewerId: null, autoSign: ["engagement"] }, [], false)).toBe("Draw the firm signature before turning on automatic signing.");
  });

  it("keeps a switch for a document added later", () => {
    const added = "33333333-3333-4333-8333-333333333333";
    const engagement = "44444444-4444-4444-8444-444444444444";
    const payment = "55555555-5555-4555-8555-555555555555";
    const documents = [
      { id: engagement, kind: "engagement" },
      { id: payment, kind: "payment" },
      { id: added, kind: null },
    ];
    expect(autoSignForDocuments(["engagement", added], documents)).toEqual([engagement, added]);
    expect(signsAutomatically(["engagement"], { id: payment, kind: "payment" })).toBe(false);
    expect(signsAutomatically([added], { id: added, kind: null })).toBe(true);
  });
});
