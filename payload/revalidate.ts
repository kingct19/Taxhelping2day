import { revalidateTag } from "next/cache";
import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, GlobalAfterChangeHook, RequestContext } from "payload";
import { siteContentTag } from "../lib/cms-env";

function refresh(context: RequestContext, status: unknown): void {
  if (context.skipRevalidate || status === "draft") return;
  revalidateTag(siteContentTag, { expire: 0 });
}

export const revalidateAfterChange: CollectionAfterChangeHook = ({ doc, context }) => {
  refresh(context, doc?._status);
  return doc;
};

export const revalidateAfterDelete: CollectionAfterDeleteHook = ({ doc, context }) => {
  refresh(context, undefined);
  return doc;
};

export const revalidateGlobal: GlobalAfterChangeHook = ({ doc, context }) => {
  refresh(context, doc?._status);
  return doc;
};
