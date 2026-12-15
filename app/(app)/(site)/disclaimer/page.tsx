import type { Metadata } from "next";
import { PageBody, pageFrame, SiteFrame } from "@/components/site-frame";
import { getPage } from "@/lib/cms";

export const metadata: Metadata = {
  title: "Disclaimer",
  description: "What this website is, and what it is not, for TaxHelping2Day LLC.",
  alternates: { canonical: "/disclaimer" },
};

export default async function DisclaimerPage() {
  const page = await getPage("disclaimerPage");
  return (
    <SiteFrame {...pageFrame(page)}>
      <PageBody body={page.body} />
    </SiteFrame>
  );
}
