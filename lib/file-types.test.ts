import { describe, expect, it } from "vitest";
import { fileHeaders, sniffFile } from "@/lib/file-types";

const pdf = Buffer.from("%PDF-1.7\n...");
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const html = Buffer.from("<html><script>alert(1)</script></html>");
const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

describe("sniffFile", () => {
  it("recognizes documents by their bytes, not their name", () => {
    expect(sniffFile("w2.pdf", pdf)).toEqual({ contentType: "application/pdf", inline: true });
    expect(sniffFile("photo.jpg", png)).toEqual({ contentType: "image/png", inline: true });
    expect(sniffFile("ledger.csv", Buffer.from("date,amount\n1/1,20\n"))?.contentType).toBe("text/csv");
  });

  it("rejects HTML, SVG, and disguised files", () => {
    expect(sniffFile("x.html", html)).toBeNull();
    expect(sniffFile("x.svg", svg)).toBeNull();
    expect(sniffFile("x.pdf", html)).toBeNull();
    expect(sniffFile("x.csv", html)).toBeNull();
  });
});

describe("fileHeaders", () => {
  it("previews a PDF inline", () => {
    const headers = fileHeaders({ name: "W-2.pdf", bytes: pdf, preview: true });
    expect(headers["Content-Type"]).toBe("application/pdf");
    expect(headers["Content-Disposition"]).toMatch(/^inline;/);
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
  });

  it("forces a sandboxed download for anything that could run script", () => {
    const headers = fileHeaders({ name: "x.html", bytes: html, preview: true, fallbackType: "text/html" });
    expect(headers["Content-Type"]).toBe("application/octet-stream");
    expect(headers["Content-Disposition"]).toMatch(/^attachment;/);
    expect(headers["Content-Security-Policy"]).toMatch(/^sandbox/);
  });

  it("keeps unusual filenames from breaking the header", () => {
    const headers = fileHeaders({ name: 'Mañana "W-2"\r\n.pdf', bytes: pdf, preview: false });
    expect(headers["Content-Disposition"]).toContain('filename="Ma_ana W-2.pdf"');
    expect(headers["Content-Disposition"]).toContain("filename*=UTF-8''Ma%C3%B1ana%20%22W-2%22.pdf");
  });
});
