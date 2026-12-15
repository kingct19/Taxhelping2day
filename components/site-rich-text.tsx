import type { SerializedEditorState } from "@payloadcms/richtext-lexical/lexical";
import { RichText } from "@payloadcms/richtext-lexical/react";

export function SiteRichText({ data }: { data: SerializedEditorState }) {
  return <RichText data={data} className="site-copy flex flex-col gap-4 text-pretty" />;
}
