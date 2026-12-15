import type { Metadata } from "next";
import { PageBody, pageFrame, SiteFrame } from "@/components/site-frame";
import { getPage } from "@/lib/cms";

export const metadata: Metadata = {
  title: "Photo credits",
  description: "Photographers and licenses for the pictures on the TaxHelping2Day website.",
  alternates: { canonical: "/photo-credits" },
};

export default async function PhotoCreditsPage() {
  const page = await getPage("photoCreditsPage");
  return (
    <SiteFrame {...pageFrame(page)}>
      <ul className="flex flex-col gap-5">
        {page.credits.map((credit) => (
          <li key={credit.id ?? credit.label} className="flex flex-col gap-1 border-t pt-5">
            <p className="font-medium">{credit.label}</p>
            <p className="text-muted-foreground">
              <span>{credit.creator}</span>. <a href={credit.licenseUrl}>{credit.license}</a>. Via <a href={credit.sourceUrl}>{credit.sourceLabel}</a>.
            </p>
          </li>
        ))}
      </ul>
      <PageBody body={page.body} />
    </SiteFrame>
  );
}
