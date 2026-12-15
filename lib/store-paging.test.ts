import { describe, expect, it, vi } from "vitest";
import { selectAll } from "@/lib/store";

function table(size: number) {
  const rows = Array.from({ length: size }, (_, index) => ({ id: index }));
  const page = vi.fn(async (from: number, to: number) => ({ data: rows.slice(from, to + 1), error: null }));
  return { rows, page };
}

describe("selectAll", () => {
  it("reads past Supabase's 1,000-row cap", async () => {
    const { rows, page } = table(2500);
    expect(await selectAll(page)).toEqual(rows);
    expect(page.mock.calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });

  it("asks once more when the last page is exactly full", async () => {
    const { page } = table(1000);
    expect(await selectAll(page)).toHaveLength(1000);
    expect(page).toHaveBeenCalledTimes(2);
  });

  it("stops after one call for an empty table", async () => {
    const { page } = table(0);
    expect(await selectAll(page)).toEqual([]);
    expect(page).toHaveBeenCalledTimes(1);
  });

  it("throws the database error instead of returning a partial list", async () => {
    const page = vi.fn(async (from: number) => (from === 0 ? { data: Array.from({ length: 1000 }, () => ({})), error: null } : { data: null, error: { message: "timeout" } }));
    await expect(selectAll(page)).rejects.toThrow("timeout");
  });
});
