import { getStaffProfile } from "@/lib/auth";
import { finishGoogle } from "@/lib/integrations/google";
import { finishMonday } from "@/lib/integrations/monday";
import { requireProvider } from "@/lib/integrations/oauth";
import { finishQuickBooks } from "@/lib/integrations/quickbooks";
import { finishResend } from "@/lib/integrations/resend-auth";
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
    switch (provider) {
      case "google":
        await finishGoogle(url.origin, code, state);
        break;
      case "monday":
        await finishMonday(url.origin, code, state);
        break;
      case "quickbooks":
        await finishQuickBooks(url.origin, code, state, url.searchParams.get("realmId") ?? "");
        break;
      case "resend":
        await finishResend(url.origin, code, state);
        break;
      default: {
        const exhaustive: never = provider;
        return exhaustive;
      }
    }
  } catch (error) {
    console.error(error);
    redirect(`/settings/integrations?error=${provider}`);
  }
  redirect("/settings/integrations");
}
