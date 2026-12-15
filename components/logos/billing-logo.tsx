import type { SVGProps } from "react";
import { QuickBooksLogo } from "@/components/logos/quickbooks";
import { StripeLogo } from "@/components/logos/stripe";
import type { InvoicingProvider } from "@/lib/integrations/invoicing-provider";

export function BillingLogo({ provider, ...props }: { provider: InvoicingProvider } & Omit<SVGProps<SVGSVGElement>, "type"> & { title?: string }) {
  switch (provider) {
    case "quickbooks":
      return <QuickBooksLogo {...props} />;
    case "stripe":
      return <StripeLogo {...props} />;
    default: {
      const exhaustive: never = provider;
      return exhaustive;
    }
  }
}
