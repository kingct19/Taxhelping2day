import { describe, expect, it } from "vitest";
import { withDefaults } from "@/lib/cms-defaults";
import { richText } from "@/lib/rich-text";

const body = richText([{ paragraph: ["Built-in text."] }]);

describe("withDefaults", () => {
  it("keeps values the editor filled in", () => {
    expect(withDefaults({ title: "Default", count: 1 }, { title: "Edited", count: 3 })).toEqual({ title: "Edited", count: 3 });
  });

  it("falls back for empty or missing values", () => {
    expect(withDefaults({ title: "Default", lede: "Lede" }, { title: "", lede: null })).toEqual({ title: "Default", lede: "Lede" });
    expect(withDefaults({ group: { label: "Call" } }, undefined)).toEqual({ group: { label: "Call" } });
  });

  it("uses default lists only when the editor's list is empty", () => {
    expect(withDefaults([{ label: "A" }], [])).toEqual([{ label: "A" }]);
    expect(withDefaults([{ label: "A" }], [{ label: "B", id: "1" }])).toEqual([{ label: "B", id: "1" }]);
  });

  it("treats rich text without words as empty", () => {
    const blank = richText([{ paragraph: [""] }]);
    expect(withDefaults(body, blank)).toBe(body);
    const edited = richText([{ paragraph: ["Edited."] }]);
    expect(withDefaults(body, edited)).toBe(edited);
    expect(withDefaults(null, blank)).toBeNull();
    expect(withDefaults(null, edited)).toBe(edited);
  });

  it("ignores fields the defaults do not know", () => {
    expect(withDefaults({ title: "Default" }, { title: "Edited", id: 4, _status: "draft" })).toEqual({ title: "Edited" });
  });
});
