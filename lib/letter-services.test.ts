import { describe, expect, it } from "vitest";
import { estimatesRecommended, letterServices } from "@/lib/letter-services";
import { parseDesk } from "@/lib/return-desk";
import { primaryFilingType } from "@/lib/types";

describe("letterServices", () => {
  it("includes audit representation with tax work", () => {
    expect(letterServices(["tax_return"], ["individual"])).toEqual({
      services: ["Tax Filing Services", "Audit Representation"],
      retainer: false,
      auditIncluded: true,
    });
  });

  it("names corporate filing on its own", () => {
    expect(letterServices(["tax_return"], ["corporate"]).services).toEqual(["Corporate Tax Filing (Form 1120, 1120-S, or 1065)", "Audit Representation"]);
    expect(letterServices(["tax_return"], ["individual", "corporate"]).services).toEqual([
      "Tax Filing Services",
      "Corporate Tax Filing (Form 1120, 1120-S, or 1065)",
      "Audit Representation",
    ]);
  });

  it("leaves audit representation out of service-only letters", () => {
    const scope = letterServices(["bookkeeping", "estimates"]);
    expect(scope.auditIncluded).toBe(false);
    expect(scope.retainer).toBe(true);
    expect(scope.services).toContain("Quarterly Estimated Tax Payments");
    expect(scope.services).not.toContain("Audit Representation");
  });
});

describe("estimatesRecommended", () => {
  it("recommends quarterly estimates to business and corporate tax clients", () => {
    expect(estimatesRecommended(["tax_return"], "business")).toBe(true);
    expect(estimatesRecommended(["tax_return"], "corporate")).toBe(true);
    expect(estimatesRecommended(["tax_return"], "individual")).toBe(false);
    expect(estimatesRecommended(["tax_return", "estimates"], "business")).toBe(false);
    expect(estimatesRecommended(["bookkeeping"], "business")).toBe(false);
  });
});

describe("corporate profiles", () => {
  it("count as business taxpayers", () => {
    expect(primaryFilingType(["corporate"])).toBe("business");
  });
});

describe("document overrides on the desk", () => {
  it("keeps valid entries and drops the rest", () => {
    const desk = parseDesk({
      documentOverrides: {
        added: [{ kind: "other", title: " Lease ", detail: "Signed copy", required: true }, { kind: "nope", title: "Bad" }, { kind: "other", title: "" }],
        removed: ["Photo ID", "Photo ID", 4],
      },
    });
    expect(desk.documentOverrides).toEqual({
      added: [{ kind: "other", title: "Lease", detail: "Signed copy", required: true }],
      removed: ["Photo ID"],
    });
    expect(parseDesk({}).documentOverrides).toEqual({ added: [], removed: [] });
  });
});
