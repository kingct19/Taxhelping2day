import { beforeEach, describe, expect, it, vi } from "vitest";

const staged = vi.hoisted(() => new Map<string, Buffer>());

vi.mock("@/lib/store", () => ({
  getStore: () => ({
    takeStagedUpload: async (path: string) => {
      const bytes = staged.get(path) ?? null;
      staged.delete(path);
      return bytes;
    },
  }),
}));

const { readUpload, readUploads } = await import("@/lib/uploads");

const pdf = Buffer.from("%PDF-1.7\n...");

function form(entries: Array<[string, string | File]>) {
  const data = new FormData();
  for (const [key, value] of entries) data.append(key, value);
  return data;
}

describe("readUploads", () => {
  beforeEach(() => staged.clear());

  it("reads a direct file and labels it by its bytes", async () => {
    const upload = await readUpload(form([["file", new File([pdf], "w2.pdf", { type: "text/html" })]]), "file", "client-1");
    expect(upload?.contentType).toBe("application/pdf");
  });

  it("reads a staged upload once, only from the uploader's own folder", async () => {
    staged.set("staging/client-1/a", pdf);
    staged.set("staging/client-2/b", pdf);
    const mine = form([["files", JSON.stringify({ staged: "staging/client-1/a", name: "w2.pdf" })]]);
    expect((await readUploads(mine, "files", "client-1"))[0]?.name).toBe("w2.pdf");
    await expect(readUploads(mine, "files", "client-1")).rejects.toThrow("did not finish");
    const theirs = form([["files", JSON.stringify({ staged: "staging/client-2/b", name: "w2.pdf" })]]);
    await expect(readUploads(theirs, "files", "client-1")).rejects.toThrow("not yours");
  });

  it("refuses HTML dressed up as a document", async () => {
    const html = new File(["<html><script>alert(1)</script></html>"], "w2.pdf", { type: "application/pdf" });
    await expect(readUpload(form([["file", html]]), "file", "client-1")).rejects.toThrow("Upload a PDF");
  });
});
