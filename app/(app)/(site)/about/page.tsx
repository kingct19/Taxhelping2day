import type { Metadata } from "next";
import Link from "next/link";
import { PageBody, pageFrame, SiteFrame } from "@/components/site-frame";
import { SiteRichText } from "@/components/site-rich-text";
import { CoverImage } from "@/components/site-ui";
import { getPage, getSiteSettings } from "@/lib/cms";

export const metadata: Metadata = {
  title: "Our firm",
  description: "TaxHelping2Day LLC is a private tax practice in Hamilton, Texas, led by Laura Wallace, an enrolled agent.",
  alternates: { canonical: "/about" },
};

export default async function AboutPage() {
  const [{ lauraPhoto, practicePhoto }, page] = await Promise.all([getSiteSettings(), getPage("aboutPage")]);
  return (
    <SiteFrame {...pageFrame(page)} image={practicePhoto.src} imageAlt={practicePhoto.alt}>
      <div className="grid items-center gap-8 sm:grid-cols-[12rem_minmax(0,1fr)]">
        <Link href="/about/laura-wallace">
          <CoverImage src={lauraPhoto.src} alt={lauraPhoto.alt} sizes="12rem" className="aspect-square rounded-3xl" />
        </Link>
        {page.intro ? (
          <div>
            <SiteRichText data={page.intro} />
          </div>
        ) : null}
      </div>
      <PageBody body={page.body} />
    </SiteFrame>
  );
}
