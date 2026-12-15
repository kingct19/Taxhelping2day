import { describe, expect, it } from "vitest";
import { clientImportLimit, clientImportTemplate, parseClientCsv, parseCsv } from "@/lib/client-import";

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, CRLF and a byte-order mark", () => {
    expect(parseCsv('\uFEFFname,email\r\n"Lee, Jordan","a@b.co"\r\n"Say ""hi""",c@d.co\n\n')).toEqual([
      ["name", "email"],
      ["Lee, Jordan", "a@b.co"],
      ['Say "hi"', "c@d.co"],
    ]);
  });
});

describe("parseClientCsv", () => {
  it("reads the template", () => {
    const { rows, problems } = parseClientCsv(clientImportTemplate);
    expect(problems).toEqual([]);
    expect(rows).toEqual([
      { name: "Jordan Lee", email: "jordan@example.com", taxpayerType: "individual", services: ["tax_return"] },
      { name: "Lee Holdings LLC", email: "books@leeholdings.example", taxpayerType: "business", services: ["bookkeeping", "payroll"] },
    ]);
  });

  it("only needs name and email, in any column order", () => {
    const { rows } = parseClientCsv("Email,Name\n  Pat@Example.com ,Pat Doe\n");
    expect(rows).toEqual([{ name: "Pat Doe", email: "pat@example.com", taxpayerType: null, services: [] }]);
  });

  it("accepts service names written out", () => {
    const { rows } = parseClientCsv('name,email,services\nPat,pat@example.com,"Tax return, Quarterly estimates | tax planning"\n');
    expect(rows[0]?.services).toEqual(["tax_return", "estimates", "planning"]);
  });

  it("reports each bad row by line and keeps the good ones", () => {
    const { rows, problems } = parseClientCsv([
      "name,email,taxpayer_type,services",
      "Ok,ok@example.com,,",
      ",nobody@example.com,,",
      "Bad,not-an-email,,",
      "Type,type@example.com,corporation,",
      "Svc,svc@example.com,,gardening",
      "Again,OK@example.com,,",
    ].join("\n"));
    expect(rows.map((row) => row.email)).toEqual(["ok@example.com"]);
    expect(problems.map((problem) => problem.line)).toEqual([3, 4, 5, 6, 7]);
    expect(problems[3]?.message).toContain("gardening");
    expect(problems[4]?.message).toContain("more than once");
  });

  it("needs a header with name and email", () => {
    expect(parseClientCsv("Pat,pat@example.com\n").problems[0]?.message).toContain("name and email");
    expect(parseClientCsv("").problems[0]?.message).toContain("empty");
  });

  it("refuses files over the limit", () => {
    const body = Array.from({ length: clientImportLimit + 1 }, (_, index) => `P${index},p${index}@example.com`);
    expect(parseClientCsv(["name,email", ...body].join("\n")).problems[0]?.message).toContain(String(clientImportLimit));
  });
});
