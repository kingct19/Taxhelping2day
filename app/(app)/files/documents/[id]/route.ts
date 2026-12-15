import { NextResponse } from "next/server";
import { canView } from "@/lib/access";
import { requireProfile } from "@/lib/auth";
import { fileHeaders } from "@/lib/file-types";
import { getStore } from "@/lib/store";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const profile = await requireProfile();
  const { id } = await context.params;
  const file = await getStore().readDocument(id);
  if (!file || !canView(profile, "documents", file.record.profileId)) {
    return new NextResponse("Not found", { status: 404 });
  }
  const bytes = new Uint8Array(file.bytes);
  const preview = new URL(request.url).searchParams.get("preview") === "1";
  return new NextResponse(bytes, { headers: fileHeaders({ name: file.record.filename, bytes, preview }) });
}
