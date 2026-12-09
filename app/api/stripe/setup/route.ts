import { NextResponse } from "next/server";
import { requireProfile } from "@/lib/auth";
import { siteUrl } from "@/lib/firm";
import { startCardSetup } from "@/lib/stripe-card";

export async function POST(request: Request) {
  const profile = await requireProfile("client");
  const origin = new URL(request.url).origin || siteUrl;
  const url = await startCardSetup(profile, origin);
  return NextResponse.redirect(url ?? new URL("/portal/signatures?card=unavailable", request.url));
}
