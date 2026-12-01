import { getStaffProfile } from "@/lib/auth";
import { finishGoogle } from "@/lib/integrations/google";
import { finishMonday } from "@/lib/integrations/monday";
import { requireProvider } from "@/lib/integrations/oauth";
import { finishQuickBooks } from "@/lib/integrations/quickbooks";
import { redirect } from "next/navigation";

export async function GET(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const provider = requireProvider((await params).provider);
  const staff = await getStaffProfile();
  if (!staff || staff.staffRank !== "owner") redirect("/settings/integrations?error=owner");
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (url.searchParams.get("error") || !code || !state) redirect("/settings/integrations?error=denied");
  try {
    if (provider === "google") await finishGoogle(url.origin, code, state);
    else if (provider === "monday") await finishMonday(url.origin, code, state);
    else await finishQuickBooks(url.origin, code, state, url.searchParams.get("realmId") ?? "");
  } catch (error) {
    console.error(error);
    redirect(`/settings/integrations?error=${provider}`);
  }
  redirect("/settings/integrations");
}
