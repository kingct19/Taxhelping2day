import { NextResponse } from "next/server";
import { requireProfile } from "@/lib/auth";
import { saveCardFromSession } from "@/lib/stripe-card";

export async function GET(request: Request) {
  const profile = await requireProfile("client");
  const sessionId = new URL(request.url).searchParams.get("session_id") ?? "";
  await saveCardFromSession(sessionId, profile.id);
  return NextResponse.redirect(new URL("/portal/signatures", request.url));
}
