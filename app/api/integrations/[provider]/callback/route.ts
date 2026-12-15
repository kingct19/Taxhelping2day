import { getStaffProfile } from "@/lib/auth";
import { finishGoogle } from "@/lib/integrations/google";
import { finishMonday } from "@/lib/integrations/monday";
import { requireProvider } from "@/lib/integrations/oauth";
import { finishQuickBooks } from "@/lib/integrations/quickbooks";
import { activeInvoicingProvider, invoicingConflictMessage } from "@/lib/integrations/invoicing-provider";
import { finishResend } from "@/lib/integrations/resend-auth";
import { finishStripe } from "@/lib/integrations/stripe-connect";
import { trustedOrigin } from "@/lib/env";
import { redirect } from "next/navigation";

export async function GET(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const provider = requireProvider((await params).provider);
  const staff = await getStaffProfile();
  if (!staff || staff.staffRank !== "owner") redirect("/settings/integrations?error=owner");
  const url = new URL(request.url);
  const origin = trustedOrigin(url.origin);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (url.searchParams.get("error") || !code || !state) redirect("/settings/integrations?error=denied");
  if (invoicingConflictMessage(provider, await activeInvoicingProvider())) redirect("/settings/integrations?error=invoicing");
  try {
    switch (provider) {
      case "google":
        await finishGoogle(origin, code, state);
        break;
      case "monday":
        await finishMonday(origin, code, state);
        break;
      case "quickbooks":
        await finishQuickBooks(origin, code, state, url.searchParams.get("realmId") ?? "");
        break;
      case "resend":
        await finishResend(origin, code, state);
        break;
      case "stripe":
        await finishStripe(origin, code, state);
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
