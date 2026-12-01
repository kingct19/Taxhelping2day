import { describe, expect, it } from "vitest";
import { parseDesk } from "@/lib/return-desk";
import {
  boardName,
  dataFolderKind,
  filingBoardStatus,
  finalBoardStatus,
  folderName,
  infoNeededLabel,
  mondayColumnValues,
  nextInvoiceStatus,
  parseDollars,
} from "@/lib/integrations/rules";

describe("board names", () => {
  it("puts the last name first", () => {
    expect(boardName("Jane Doe")).toBe("Doe, Jane");
    expect(boardName("Doe, Jane")).toBe("Doe, Jane");
    expect(folderName("Jane/Doe")).toBe("Doe, Jane");
  });
});

describe("Monday status", () => {
  it("keeps a rejection ahead of an accepted state return", () => {
    expect(filingBoardStatus([
      { jurisdiction: "federal", status: "rejected" },
      { jurisdiction: "state", status: "accepted" },
    ])).toBe("Rejected");
  });

  it("accepts only after the federal return is accepted and nothing is still out", () => {
    expect(filingBoardStatus([
      { jurisdiction: "state", status: "accepted" },
      { jurisdiction: "federal", status: "transmitted" },
    ])).toBe("Transmitted");
    expect(filingBoardStatus([
      { jurisdiction: "federal", status: "accepted" },
      { jurisdiction: "state", status: "accepted" },
    ])).toBe("Accepted");
    expect(filingBoardStatus([{ jurisdiction: "state", status: "accepted" }])).toBeNull();
  });

  it("does not replace a rejection with In Progress when the file is back in preparation", () => {
    expect(finalBoardStatus({
      stage: "preparation",
      preparerAssigned: true,
      filings: [{ jurisdiction: "federal", status: "rejected" }],
    })).toBe("Rejected");
  });

  it("marks an assigned file before preparation", () => {
    expect(finalBoardStatus({ stage: "documents", preparerAssigned: true, filings: [] })).toBe("Assigned");
    expect(finalBoardStatus({ stage: "preparation", preparerAssigned: true, filings: [] })).toBe("In Progress");
  });
});

describe("info needed", () => {
  it("waits until every blocking request is accepted or waived", () => {
    expect(infoNeededLabel([{ block: "filing", state: "responded" }])).toBe("Need Info");
    expect(infoNeededLabel([{ block: "start", state: "accepted" }, { block: "info", state: "open" }])).toBe("Obtained Docs");
    expect(infoNeededLabel([])).toBeNull();
  });
});

describe("invoices and figures", () => {
  it("keeps a connected invoice as a draft until it is sent", () => {
    expect(nextInvoiceStatus({ connected: true, requested: "sent", current: "draft" })).toBe("draft");
    expect(nextInvoiceStatus({ connected: true, requested: "draft", current: "sent" })).toBe("sent");
    expect(nextInvoiceStatus({ connected: true, requested: "waived", current: "draft" })).toBe("waived");
    expect(nextInvoiceStatus({ connected: false, requested: "sent", current: "draft" })).toBe("sent");
  });

  it("reads dollar amounts and stores the return figures", () => {
    expect(parseDollars("$1,240.50")).toBe(124050);
    expect(parseDollars("")).toBeNull();
    expect(parseDesk({ agiCents: 100, federalDirection: "refund", federalCents: 20 }).agiCents).toBe(100);
    expect(parseDesk({ federalDirection: "nope" }).federalDirection).toBeNull();
  });
});

describe("Monday columns and Drive folders", () => {
  it("encodes status labels and numbers for the mapped columns", () => {
    expect(mondayColumnValues({
      columns: {
        finalStatus: { id: "status", title: "Status", type: "status" },
        agi: { id: "numbers", title: "AGI", type: "numbers" },
      },
      name: "Doe, Jane",
      preparer: "Ada",
      finalStatus: "Assigned",
      infoNeeded: null,
      agi: 50000,
      federal: null,
    })).toEqual({ status: { label: "Assigned" }, numbers: "50000" });
  });

  it("keeps identity documents out of the tax-year folder", () => {
    expect(dataFolderKind("photo_id", "return")).toBe("data");
    expect(dataFolderKind("w2", "return")).toBe("year");
    expect(dataFolderKind("other", null)).toBe("data");
  });
});
