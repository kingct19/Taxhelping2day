import { describe, expect, it } from "vitest";
import { deliveredReturn, returnDeliveryMessage } from "@/lib/return-delivery";

describe("deliveredReturn", () => {
  const message = {
    returnId: "return-1",
    documentId: "doc-1",
    body: returnDeliveryMessage,
    kind: "message",
    createdAt: "2026-12-01T00:00:00.000Z",
  };

  it("keeps the latest finished return for that file", () => {
    const newer = { ...message, documentId: "doc-2", createdAt: "2026-12-02T00:00:00.000Z" };
    expect(deliveredReturn([message, newer, { ...message, kind: "event", documentId: "doc-3" }], "return-1")?.documentId).toBe("doc-2");
    expect(deliveredReturn([message], "return-2")).toBeNull();
  });

  it("still finds returns delivered with the earlier wording", () => {
    const earlier = { ...message, body: "Please review and sign return, if you have any questions or would like to set an appointment for a call to go over your return to message us @ taxhelping2day@gmail.com" };
    expect(deliveredReturn([earlier], "return-1")?.documentId).toBe("doc-1");
  });
});
