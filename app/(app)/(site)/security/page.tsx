import type { Metadata } from "next";
import { PageBody, pageFrame, SiteFrame } from "@/components/site-frame";
import { getPage } from "@/lib/cms";

export const metadata: Metadata = {
  title: "Security",
  description: "How TaxHelping2Day keeps client records private, encrypted, and limited to you and our team.",
  alternates: { canonical: "/security" },
};

export default async function SecurityPage() {
  const page = await getPage("securityPage");
  return (
    <SiteFrame {...pageFrame(page)}>
      <PageBody body={page.body} />
    </SiteFrame>
  );
}
