import { NextResponse } from "next/server";
import { requireProfile } from "@/lib/auth";
import { trustedOrigin } from "@/lib/env";
import { startCardSetup } from "@/lib/stripe-card";

export async function POST(request: Request) {
  const profile = await requireProfile("client");
  const origin = trustedOrigin(new URL(request.url).origin);
  const url = await startCardSetup(profile, origin).catch((error: unknown) => {
    console.error(error);
    return null;
  });
  return NextResponse.redirect(url ?? new URL("/portal/signatures?card=unavailable", request.url), 303);
}
