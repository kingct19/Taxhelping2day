import type { SerializedEditorState } from "@payloadcms/richtext-lexical/lexical";

type Segment = string | { text: string; href: string };
export type RichBlock = { heading: string } | { paragraph: Segment[] };

function textNode(text: string) {
  return { type: "text", text, format: 0, style: "", mode: "normal", detail: 0, version: 1 };
}

function inlineNode(segment: Segment) {
  if (typeof segment === "string") return textNode(segment);
  return {
    type: "link",
    version: 3,
    direction: "ltr",
    format: "",
    indent: 0,
    fields: { linkType: "custom", url: segment.href, newTab: false },
    children: [textNode(segment.text)],
  };
}

function blockNode(block: RichBlock) {
  const shared = { direction: "ltr", format: "", indent: 0, version: 1 };
  if ("heading" in block) return { ...shared, type: "heading", tag: "h2", children: [textNode(block.heading)] };
  return { ...shared, type: "paragraph", textFormat: 0, textStyle: "", children: block.paragraph.map(inlineNode) };
}

export function richText(blocks: RichBlock[]): SerializedEditorState {
  return {
    root: { type: "root", direction: "ltr", format: "", indent: 0, version: 1, children: blocks.map(blockNode) },
  } as unknown as SerializedEditorState;
}

function hasText(node: unknown): boolean {
  if (!node || typeof node !== "object") return false;
  if ("text" in node && typeof node.text === "string" && node.text.trim()) return true;
  if (!("children" in node) || !Array.isArray(node.children)) return false;
  return node.children.some(hasText);
}

export function richTextFilled(value: unknown): value is SerializedEditorState {
  return Boolean(value && typeof value === "object" && "root" in value && hasText(value.root));
}
