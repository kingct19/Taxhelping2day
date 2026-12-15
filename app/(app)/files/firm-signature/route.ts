import { NextResponse } from "next/server";
import { requireProfile } from "@/lib/auth";
import { getStore } from "@/lib/store";

export async function GET() {
  await requireProfile("staff");
  const bytes = await getStore().readRepresentativeSignature();
  if (!bytes) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, no-store",
    },
  });
}
