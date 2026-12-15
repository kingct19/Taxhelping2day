import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultFilingCatalog } from "@/lib/filing-catalog";

const state = vi.hoisted(() => ({ role: "staff" as "staff" | "client" }));

const store = vi.hoisted(() => ({
  listProfiles: vi.fn(async () => [
    { id: "c1", role: "client", name: "Maria Lopez", email: "maria@example.com", phone: "555-0100", spouseName: "", archivedAt: null },
    { id: "c2", role: "client", name: "Old Client", email: "old@example.com", phone: "", spouseName: "", archivedAt: "2026-01-01T00:00:00Z" },
    { id: "s1", role: "staff", name: "Maria Staff", email: "staff@example.com", phone: "", spouseName: "", archivedAt: null },
  ]),
  listTeamReturns: vi.fn(async () => [
    { id: "r1", profileId: "c1", taxYear: 2025, taxpayerType: "individual", filingTypeId: "individual", services: ["tax_return"], entity: "", archivedAt: null },
    { id: "r2", profileId: "c2", taxYear: 2024, taxpayerType: "individual", filingTypeId: "individual", services: ["tax_return"], entity: "Old LLC", archivedAt: null },
  ]),
  getFilingCatalog: vi.fn(async () => defaultFilingCatalog()),
}));

vi.mock("@/lib/auth", () => ({
  requireProfile: async (role: string) => {
    if (role !== state.role) throw new Error("redirect:/login");
    return { id: "s1", role: state.role };
  },
}));
vi.mock("@/lib/store", () => ({ getStore: () => store }));

const { searchDesk } = await import("@/lib/desk-search-actions");

describe("searchDesk", () => {
  beforeEach(() => {
    state.role = "staff";
  });

  it("finds clients and their returns by name, leaving staff out", async () => {
    const hits = await searchDesk("maria");
    expect(hits.filter((hit) => hit.group === "Clients").map((hit) => hit.href)).toEqual(["/contacts/c1"]);
    expect(hits.filter((hit) => hit.group === "Returns").map((hit) => hit.href)).toEqual(["/returns/c1/r1"]);
  });

  it("matches a return by entity and marks archived clients", async () => {
    expect((await searchDesk("old llc")).map((hit) => hit.href)).toEqual(["/returns/c2/r2"]);
    expect((await searchDesk("old client"))[0]).toMatchObject({ href: "/contacts/c2", label: "Old Client (archived)" });
  });

  it("ignores one-letter queries and refuses clients", async () => {
    expect(await searchDesk("m")).toEqual([]);
    state.role = "client";
    await expect(searchDesk("maria")).rejects.toThrow("redirect:/login");
  });
});
