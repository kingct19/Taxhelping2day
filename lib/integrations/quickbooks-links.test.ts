import { describe, expect, it } from "vitest";
import { companyLinks, forCompany } from "@/lib/integrations/quickbooks-links";
import type { IntegrationLink } from "@/lib/integrations/repository";

function link(meta: Record<string, unknown>): IntegrationLink {
  return { provider: "quickbooks", purpose: "customer", profileId: "p1", returnId: null, subjectId: "p1", externalId: "42", meta };
}

describe("QuickBooks company links", () => {
  it("keeps links from the connected company and untagged links", () => {
    expect(forCompany(link({ realmId: "live" }), "live")).not.toBeNull();
    expect(forCompany(link({}), "live")).not.toBeNull();
  });

  it("ignores links from another company", () => {
    expect(forCompany(link({ realmId: "sandbox" }), "live")).toBeNull();
    expect(companyLinks([link({ realmId: "sandbox" }), link({ realmId: "live" })], "live")).toHaveLength(1);
  });
});
