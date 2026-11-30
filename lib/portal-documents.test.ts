import { describe, expect, it } from "vitest";
import { documentBucket, returnBucket, returnSummary, workerFor } from "@/lib/portal-documents";
import { firm } from "@/lib/firm";
import type { RequirementCardModel, RequirementStatus } from "@/lib/client-home";
import type { Profile } from "@/lib/types";

function card(status: RequirementCardModel["status"]): RequirementCardModel {
  return {
    id: status,
    title: status,
    detail: "",
    status,
    required: true,
    correction: null,
    files: [],
    kind: null,
    upload: null,
    respond: null,
    allowUnavailable: false,
    anchors: [],
  };
}

function person(role: Profile["role"], overrides: Partial<Profile> = {}): Profile {
  return {
    id: "person-1",
    email: "owner@example.com",
    role,
    staffRank: "staff",
    staffStatus: "active",
    name: "Sam Reviewer",
    phone: "(254) 555-0100",
    address: "",
    city: "",
    state: "",
    zip: "",
    taxpayerType: "individual",
    taxIdLast4: null,
    spouseName: "",
    taxYears: "",
    createdAt: "2026-01-01T00:00:00.000Z",
    starred: false,
    snoozedUntil: null,
    avatarPath: "avatar.jpg",
    portalAcceptedAt: null,
    ...overrides,
  };
}

describe("document buckets", () => {
  it("sorts each requirement status", () => {
    const expected: Record<RequirementStatus, "need" | "review" | "complete"> = {
      needed: "need",
      correction: "need",
      uploaded: "review",
      under_review: "review",
      accepted: "complete",
      not_applicable: "complete",
    };
    for (const [status, bucket] of Object.entries(expected) as [RequirementStatus, "need" | "review" | "complete"][]) {
      expect(documentBucket(status)).toBe(bucket);
    }
  });

  it("keeps a return in need until every card has moved on", () => {
    expect(returnBucket([])).toBe("need");
    expect(returnBucket([card("accepted"), card("needed")])).toBe("need");
    expect(returnBucket([card("uploaded"), card("accepted")])).toBe("review");
    expect(returnBucket([card("accepted"), card("not_applicable")])).toBe("complete");
  });
});

describe("returnSummary", () => {
  it("keeps the current copy for each count", () => {
    expect(returnSummary(0, 0, 2)).toBe("These records are complete.");
    expect(returnSummary(0, 0, 0)).toBe("No records are on this return yet.");
    expect(returnSummary(1, 1, 2)).toBe("1 file still needs to be sent. 1 is under review. 2 are complete.");
    expect(returnSummary(2, 0, 1)).toBe("2 files still need to be sent. 1 is complete.");
  });
});

describe("workerFor", () => {
  it("uses the assigned staff member, otherwise the firm", () => {
    const staff = person("staff");
    const client = person("client", { id: "client-1", name: "Ada Client" });
    const people = new Map<string, Profile>([
      [staff.id, staff],
      [client.id, client],
    ]);
    expect(workerFor(staff.id, people)).toMatchObject({
      id: staff.id,
      name: "Sam Reviewer",
      assigned: true,
      phoneHref: "tel:+12545550100",
    });
    expect(workerFor(client.id, people)).toMatchObject({
      id: "firm",
      name: firm.representative,
      email: firm.email,
      assigned: false,
      phoneHref: firm.phoneHref,
    });
    expect(workerFor(null, people).assigned).toBe(false);
    expect(workerFor(staff.id, new Map([[staff.id, person("staff", { name: "", phone: "" })]]))).toMatchObject({
      name: firm.representative,
      phoneHref: firm.phoneHref,
      assigned: true,
    });
  });
});
