import { NextResponse } from "next/server";
import { canView } from "@/lib/access";
import { requireProfile } from "@/lib/auth";
import { fileHeaders } from "@/lib/file-types";
import { signatureDownloadName } from "@/lib/return-documents";
import { getStore } from "@/lib/store";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const profile = await requireProfile();
  const { id } = await context.params;
  const file = await getStore().readSignature(id);
  if (!file || !canView(profile, "signedForms", file.record.profileId)) {
    return new NextResponse("Not found", { status: 404 });
  }
  const preview = new URL(request.url).searchParams.get("preview") === "1";
  const bytes = new Uint8Array(file.bytes);
  return new NextResponse(bytes, { headers: fileHeaders({ name: signatureDownloadName(file.record.kind), bytes, preview }) });
}
