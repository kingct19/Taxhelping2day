import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { backupName, listBucket, restorePath } from "@/lib/integrations/bucket-backup";

describe("portal file backup names", () => {
  it("round-trips nested storage paths", () => {
    const name = backupName({ path: "c1f0/abc~1 copy.pdf", updatedAt: "2026-12-14T10:00:00.000Z" });
    expect(name).not.toContain("/");
    expect(name.endsWith("~20261214100000000")).toBe(true);
    expect(restorePath(name)).toBe("c1f0/abc~1 copy.pdf");
  });

  it("gives a changed file a new name so the next run copies it", () => {
    const path = "firm/representative-signature.png";
    expect(backupName({ path, updatedAt: "2026-01-01T00:00:00Z" })).not.toBe(backupName({ path, updatedAt: "2026-02-01T00:00:00Z" }));
  });

  it("ignores names that were not written by the backup", () => {
    expect(restorePath("notes.txt")).toBeNull();
    expect(restorePath("%E0%A4%A~1")).toBeNull();
  });
});

describe("listBucket", () => {
  it("walks folders and keeps file metadata", async () => {
    const tree: Record<string, { name: string; id: string | null; updated_at?: string; metadata?: { mimetype: string } }[]> = {
      "": [{ name: "firm", id: null }, { name: "p1", id: null }],
      firm: [{ name: "logo.png", id: "1", updated_at: "2026-01-01T00:00:00Z", metadata: { mimetype: "image/png" } }],
      p1: [{ name: "doc", id: "2", updated_at: "2026-01-02T00:00:00Z" }],
    };
    const client = {
      storage: { from: () => ({ list: async (prefix: string) => ({ data: tree[prefix] ?? [], error: null }) }) },
    } as unknown as SupabaseClient;
    expect(await listBucket(client)).toEqual([
      { path: "firm/logo.png", updatedAt: "2026-01-01T00:00:00Z", contentType: "image/png" },
      { path: "p1/doc", updatedAt: "2026-01-02T00:00:00Z", contentType: "application/octet-stream" },
    ]);
  });
});
