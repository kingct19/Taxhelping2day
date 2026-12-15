"use client";

import { VisualEditing } from "@focus-reactive/payload-plugin-visual-editing/client";
import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";

function subscribe() {
  return () => {};
}

const loadRichTextEditor = () => import("@focus-reactive/payload-plugin-visual-editing/rich-text");

export function CmsVisualEditing({ draft, origin, children }: { draft: boolean; origin?: string; children: React.ReactNode }) {
  const router = useRouter();
  const outsideEditor = useSyncExternalStore(subscribe, () => window.self === window.top, () => false);
  if (!draft) return children;
  return (
    <VisualEditing.Provider
      available
      framedOnly
      inlineEditing
      otherDocuments="inline"
      payloadApi={origin ? `${origin}/cms-api` : undefined}
      richTextEditor={loadRichTextEditor}
      onSave={() => router.refresh()}
    >
      <VisualEditing.Toggle />
      <VisualEditing.Overlay>{children}</VisualEditing.Overlay>
      {outsideEditor ? (
        <div className="fixed inset-x-0 bottom-0 z-50 flex flex-wrap items-center justify-center gap-3 bg-foreground px-4 py-3 text-sm text-background">
          You are seeing unpublished website drafts.
          <a href="/cms-preview/exit" className="font-medium text-primary underline">
            Show the published site
          </a>
        </div>
      ) : null}
    </VisualEditing.Provider>
  );
}
