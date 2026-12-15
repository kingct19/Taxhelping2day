import type { Metadata } from "next";
import { PageBody, pageFrame, SiteFrame } from "@/components/site-frame";
import { getPage } from "@/lib/cms";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "How TaxHelping2Day LLC collects, uses, and protects personal information on this website and in the client portal.",
  alternates: { canonical: "/privacy" },
};

export default async function PrivacyPage() {
  const page = await getPage("privacyPage");
  return (
    <SiteFrame {...pageFrame(page)}>
      <PageBody body={page.body} />
    </SiteFrame>
  );
}
