import { describe, expect, it } from "vitest";
import { emptyServiceChoices, mergeServiceWork, parseDesk, serviceWorkItems } from "@/lib/return-desk";

describe("service work", () => {
  it("fills To do for a service an older desk does not mention", () => {
    const desk = parseDesk({});
    const work = serviceWorkItems(["bookkeeping"], emptyServiceChoices(), desk.serviceWork);
    expect(work).toEqual([{ id: "bookkeeping", state: "todo" }]);
  });

  it("keeps a status the team already set and drops a service that left the file", () => {
    const kept = mergeServiceWork(["bookkeeping", "payroll"], emptyServiceChoices(), { bookkeeping: "doing", payroll: "done", planning: "todo" });
    expect(kept).toEqual({ bookkeeping: "doing", payroll: "done" });
  });

  it("starts next year at To do", () => {
    const reset = mergeServiceWork(["bookkeeping"], { ...emptyServiceChoices(), auditRequested: true }, { bookkeeping: "done", audit: "doing" }, true);
    expect(reset).toEqual({ bookkeeping: "todo", audit: "todo" });
  });
});
