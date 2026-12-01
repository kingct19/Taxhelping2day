import { getStaffProfile } from "@/lib/auth";
import { googleAuthorizeUrl } from "@/lib/integrations/google";
import { mondayAuthorizeUrl } from "@/lib/integrations/monday";
import { appConfigured, requireProvider } from "@/lib/integrations/oauth";
import { quickBooksAuthorizeUrl } from "@/lib/integrations/quickbooks";
import { redirect } from "next/navigation";

export async function GET(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const value = (await params).provider;
  if (value !== "google" && value !== "monday" && value !== "quickbooks") {
    return new Response("Not found", { status: 404 });
  }
  const provider = requireProvider(value);
  const staff = await getStaffProfile();
  if (!staff || staff.staffRank !== "owner") redirect("/settings/integrations?error=owner");
  if (!appConfigured(provider)) redirect(`/settings/integrations?error=${provider}`);
  const origin = new URL(request.url).origin;
  const url = provider === "google"
    ? await googleAuthorizeUrl(origin)
    : provider === "monday"
      ? await mondayAuthorizeUrl(origin)
      : await quickBooksAuthorizeUrl(origin);
  redirect(url);
}
