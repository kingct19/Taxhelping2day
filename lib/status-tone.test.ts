import { describe, expect, it } from "vitest";
import { letterActivity } from "@/components/letter-trail";
import { readinessLabel, type Readiness } from "@/lib/return-readiness";
import { readinessTone, stepMark } from "@/lib/status-tone";

const labels: Record<Readiness, string> = {
  blocked: "Blocked",
  needs_attention: "Needs you",
  in_progress: "In progress",
  unknown: "Check",
  not_started: "Not started",
  complete: "Done",
};

const tones: Record<Readiness, string> = {
  blocked: "destructive",
  needs_attention: "warning",
  in_progress: "progress",
  unknown: "attention",
  not_started: "neutral",
  complete: "success",
};

describe("readiness language", () => {
  it("maps each readiness to one tone and one label", () => {
    const states = Object.keys(labels) as Readiness[];
    expect(new Set(states.map((state) => readinessLabel(state))).size).toBe(states.length);
    expect(new Set(states.map((state) => readinessTone(state))).size).toBe(states.length);
    for (const state of states) {
      expect(readinessLabel(state)).toBe(labels[state]);
      expect(readinessTone(state)).toBe(tones[state]);
    }
  });

  it("keeps needs-you off the blocked step mark, and payment waiting blue", () => {
    expect(stepMark("documents", "blocked")).toBe("blocked");
    expect(stepMark("documents", "needs_attention")).toBe("needs_you");
    expect(stepMark("preparation", "in_progress")).toBe("progress");
    expect(stepMark("payment", "in_progress")).toBe("waiting");
    expect(stepMark("filing", "not_started")).toBe("plain");
  });
});

describe("letter activity", () => {
  it("describes a signed letter as a log of steps that happened", () => {
    const signed = letterActivity({
      phase: "signed",
      sentAt: "2026-12-04T21:42:00.000Z",
      openedAt: "2026-12-08T22:34:00.000Z",
      signedAt: "2026-12-08T23:10:00.000Z",
    });
    expect(signed.label).toBe("Signed");
    expect(signed.tone).toBe("success");
    expect(signed.lines.map((line) => line.label)).toEqual(["Sent", "Opened"]);
    expect([...signed.lines.map((line) => line.label), signed.label]).toEqual(["Sent", "Opened", "Signed"]);

    const sent = letterActivity({ phase: "sent", sentAt: "2026-12-08T22:34:00.000Z", openedAt: null, signedAt: null });
    expect(sent.label).toBe("Sent");
    expect(sent.tone).toBe("progress");
    expect(sent.lines).toEqual([]);
    expect(JSON.stringify(sent)).not.toContain("Not yet");
  });
});
