import { getStaffProfile } from "@/lib/auth";
import { googleAuthorizeUrl } from "@/lib/integrations/google";
import { activeInvoicingProvider, invoicingConflictMessage } from "@/lib/integrations/invoicing-provider";
import { mondayAuthorizeUrl } from "@/lib/integrations/monday";
import { appConfigured, requireProvider } from "@/lib/integrations/oauth";
import { quickBooksAuthorizeUrl } from "@/lib/integrations/quickbooks";
import { isProvider, type Provider } from "@/lib/integrations/repository";
import { resendAuthorizeUrl } from "@/lib/integrations/resend-auth";
import { stripeAuthorizeUrl } from "@/lib/integrations/stripe-connect";
import { trustedOrigin } from "@/lib/env";
import { redirect } from "next/navigation";

export async function GET(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const value = (await params).provider;
  if (!isProvider(value)) {
    return new Response("Not found", { status: 404 });
  }
  const provider = requireProvider(value);
  const staff = await getStaffProfile();
  if (!staff || staff.staffRank !== "owner") redirect("/settings/integrations?error=owner");
  if (!appConfigured(provider)) redirect(`/settings/integrations?error=${provider}`);
  if (invoicingConflictMessage(provider, await activeInvoicingProvider())) redirect("/settings/integrations?error=invoicing");
  redirect(await authorizeUrl(provider, trustedOrigin(new URL(request.url).origin)));
}

function authorizeUrl(provider: Provider, origin: string): Promise<string> {
  switch (provider) {
    case "google":
      return googleAuthorizeUrl(origin);
    case "monday":
      return mondayAuthorizeUrl(origin);
    case "quickbooks":
      return quickBooksAuthorizeUrl(origin);
    case "resend":
      return resendAuthorizeUrl(origin);
    case "stripe":
      return stripeAuthorizeUrl(origin);
    default: {
      const exhaustive: never = provider;
      return exhaustive;
    }
  }
}
