import config from "@payload-config";
import { draftMode } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import { getPayload } from "payload";

function sitePath(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/";
  return value;
}

export async function GET(request: NextRequest) {
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: request.headers });
  if (!user) {
    return new NextResponse("Sign in to the website editor to preview drafts.", { status: 403 });
  }
  (await draftMode()).enable();
  return NextResponse.redirect(new URL(sitePath(request.nextUrl.searchParams.get("path")), request.url));
}
