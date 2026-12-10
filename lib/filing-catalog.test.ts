import { describe, expect, it } from "vitest";
import { parseFilingCatalog } from "@/lib/filing-catalog";
import { defaultServiceCards } from "@/lib/service-cards";
import { scopeHousehold } from "@/lib/season";

const savedIndividual = {
  id: "individual",
  label: "Individual",
  form: "1040",
  retired: false,
  feeCents: null,
  documents: [
    { id: "individual-1", title: "Photo ID", detail: "A current identification card, so we know who we are preparing.", kind: "photo_id", required: true },
    { id: "individual-2", title: "Last year's return", detail: "So filing status, depreciation, and carryovers come forward.", kind: "prior_return", required: true },
    { id: "individual-3", title: "W-2s", detail: "Every wage statement from a job. Skip this if there were no wages.", kind: "w2", required: false },
    { id: "individual-4", title: "1099s", detail: "Interest, dividends, retirement, and contract income, if any.", kind: "1099", required: false },
  ],
};

describe("service cards", () => {
  it("fills the landing-page cards when an older catalog has none", () => {
    const catalog = parseFilingCatalog({ types: [savedIndividual] });
    expect(catalog.serviceCards.map((card) => card.id)).toEqual(defaultServiceCards().map((card) => card.id));
    expect(catalog.serviceCards.find((card) => card.id === "tax_return")?.image).toBe("/photos/stock/services/tax-preparation.jpg");
  });

  it("keeps a saved title and a stored image", () => {
    const catalog = parseFilingCatalog({
      serviceCards: [{ id: "bookkeeping", title: "Monthly books", detail: "We keep the books.", image: "service-cards/bookkeeping.png", imageAlt: "Books" }],
    });
    const bookkeeping = catalog.serviceCards.find((card) => card.id === "bookkeeping");
    expect(bookkeeping?.title).toBe("Monthly books");
    expect(bookkeeping?.image).toBe("service-cards/bookkeeping.png");
    expect(catalog.serviceCards.find((card) => card.id === "payroll")?.image).toBe("/photos/stock/services/businesses.jpg");
  });
});

describe("filing type documents", () => {
  it("adds the new household documents to a saved filing type and keeps the team's wording", () => {
    const catalog = parseFilingCatalog({ types: [savedIndividual] });
    const individual = catalog.types.find((type) => type.id === "individual");
    expect(individual?.documents.map((document) => document.title)).toEqual([
      "Photo ID",
      "Last year's return",
      "W-2s",
      "1099s",
      "Social Security cards",
      "Spouse driver's license",
      "Farm records",
      "Schedule K-1s",
    ]);
    expect(individual?.documents[0]?.detail).toBe("A current identification card, so we know who we are preparing.");
    expect(individual?.documents.find((document) => document.title === "Social Security cards")?.required).toBe(true);
    expect(individual?.documents.find((document) => document.title === "Farm records")?.required).toBe(false);
  });

  it("leaves a document off after the team removes it", () => {
    const first = parseFilingCatalog({ types: [savedIndividual] });
    const individual = first.types.find((type) => type.id === "individual");
    if (!individual) throw new Error("missing individual");
    const withoutCards = {
      ...individual,
      documents: individual.documents.filter((document) => document.title !== "Social Security cards"),
    };
    const again = parseFilingCatalog({ types: [withoutCards] });
    const titles = again.types.find((type) => type.id === "individual")?.documents.map((document) => document.title);
    expect(titles).not.toContain("Social Security cards");
    expect(titles).toContain("Spouse driver's license");
  });

  it("asks for a spouse ID, farm records, or K-1s only when that filing type includes them and they apply", () => {
    const catalog = parseFilingCatalog({ types: [savedIndividual] });
    const documents = catalog.types.find((type) => type.id === "individual")?.documents ?? [];
    const requests = documents.map((document) => ({
      kind: document.kind,
      title: document.title,
      detail: document.detail,
      required: document.required,
    }));
    const alone = scopeHousehold(requests, { taxpayerType: "individual", spouseName: "" }, []);
    expect(alone.map((item) => item.title)).not.toContain("Spouse driver's license");
    expect(alone.map((item) => item.title)).not.toContain("Farm records");
    const household = scopeHousehold(requests, { taxpayerType: "individual", spouseName: "Ada Spouse" }, ["farm"]);
    expect(household.find((item) => item.title === "Spouse driver's license")?.required).toBe(true);
    expect(household.find((item) => item.title === "Farm records")?.required).toBe(false);
    expect(household.map((item) => item.title)).not.toContain("Schedule K-1s");
  });
});
