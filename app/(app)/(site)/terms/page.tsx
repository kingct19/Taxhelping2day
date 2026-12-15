import type { Metadata } from "next";
import { PageBody, pageFrame, SiteFrame } from "@/components/site-frame";
import { getPage } from "@/lib/cms";

export const metadata: Metadata = {
  title: "Terms of agreement",
  description: "The terms for using the TaxHelping2Day website and client portal. Tax work begins only under a written engagement.",
  alternates: { canonical: "/terms" },
};

export default async function TermsPage() {
  const page = await getPage("termsPage");
  return (
    <SiteFrame {...pageFrame(page)}>
      <PageBody body={page.body} />
    </SiteFrame>
  );
}
