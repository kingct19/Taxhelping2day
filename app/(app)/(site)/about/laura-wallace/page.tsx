import type { Metadata } from "next";
import { PageBody, pageFrame, SiteFrame } from "@/components/site-frame";
import { CoverImage } from "@/components/site-ui";
import { getPage, getSiteSettings } from "@/lib/cms";

export const metadata: Metadata = {
  title: "Laura Wallace, EA",
  description: "Laura Wallace is an enrolled agent and leads TaxHelping2Day LLC, a private tax practice in Hamilton, Texas.",
  alternates: { canonical: "/about/laura-wallace" },
};

export default async function LauraPage() {
  const [{ lauraPhoto }, page] = await Promise.all([getSiteSettings(), getPage("lauraPage")]);
  return (
    <SiteFrame {...pageFrame(page)}>
      <div className="grid items-start gap-8 sm:grid-cols-[16rem_minmax(0,1fr)]">
        <div>
          <CoverImage src={lauraPhoto.src} alt={lauraPhoto.alt} sizes="16rem" priority className="aspect-square rounded-3xl" />
        </div>
        <PageBody body={page.body} />
      </div>
    </SiteFrame>
  );
}
