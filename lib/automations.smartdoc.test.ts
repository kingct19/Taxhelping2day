import { describe, expect, it } from "vitest";
import { actionKind, actionSummary, automationFromDraft, bindSmartdocAutomations, defaultAutomations, paymentAutomationId, seedSmartdocAutomations, smartdocDefaults, type Automation } from "@/lib/automations";
import { documentApplies } from "@/lib/practice-smartdocs";
import { prefillValues } from "@/lib/smartdoc-prefill";

const templateId = "11111111-1111-4111-8111-111111111111";
const templates = smartdocDefaults.map((item, index) => ({
  kind: item.kind,
  templateId: `11111111-1111-4111-8111-11111111111${index}`,
}));

describe("smartdoc automations", () => {
  it("seeds each document once and keeps a deletion", () => {
    const existing = defaultAutomations().filter((rule) => !smartdocDefaults.some((item) => item.id === rule.id));
    const first = seedSmartdocAutomations(existing, templates, []);
    expect(first.catchUp).toHaveLength(smartdocDefaults.length);
    expect(first.rules.filter((rule) => smartdocDefaults.some((item) => item.id === rule.id))).toHaveLength(smartdocDefaults.length);

    const removed = first.rules.filter((rule) => rule.id !== paymentAutomationId);
    const again = seedSmartdocAutomations(removed, templates, first.seeded);
    expect(again.catchUp).toHaveLength(0);
    expect(again.rules.some((rule) => rule.id === paymentAutomationId)).toBe(false);
  });

  it("binds hosted rules without recreating a deleted one", () => {
    const seeded = defaultAutomations();
    const bound = bindSmartdocAutomations(seeded, templates);
    expect(bound.catchUp).toHaveLength(smartdocDefaults.length);
    const deleted = bindSmartdocAutomations(seeded.filter((rule) => rule.id !== paymentAutomationId), templates);
    expect(deleted.catchUp).not.toContain(templates[0].templateId);
  });

  it("counts a document as an action", () => {
    const rule = {
      ...defaultAutomations()[0],
      moveToStage: null,
      smartdocTemplateId: templateId,
    } satisfies Automation;
    expect(actionKind(rule)).toBe("document");
    expect(actionSummary(rule, () => "Rush", () => "Payment authorization")).toBe("Send Payment authorization");
    const draft = automationFromDraft({ ...rule, emailSubject: "", emailBody: "" }, rule.id);
    expect(typeof draft).not.toBe("string");
  });

  it("sends personal, spouse, and business documents only when the return needs them", () => {
    const person = { taxpayerType: "individual", spouseName: "" };
    const joint = { taxpayerType: "individual", spouseName: "Ada King" };
    const business = { taxpayerType: "business", spouseName: "Ada King" };
    expect(documentApplies("engagement", person)).toBe(true);
    expect(documentApplies("poa_spouse", person)).toBe(false);
    expect(documentApplies("poa_spouse", joint)).toBe(true);
    expect(documentApplies("engagement_business", person)).toBe(false);
    expect(documentApplies("poa_business", business)).toBe(true);
    expect(documentApplies("engagement", business)).toBe(false);
    expect(documentApplies("payment", business)).toBe(true);
  });

  it("prefills the client name, email, phone, and printed names", () => {
    const values = prefillValues(["Name", "Email", "Printed name", "Second printed name", "Telephone", "SSN"], {
      name: "Ada King",
      email: "ada@example.com",
      address: "1 Main",
      city: "Hamilton",
      state: "TX",
      zip: "76531",
      phone: "2545550100",
      spouseName: "Sam King",
    });
    expect(values).toEqual({
      Name: "Ada King",
      Email: "ada@example.com",
      "Printed name": "Ada King",
      "Second printed name": "Sam King",
      Telephone: "2545550100",
    });
  });
});