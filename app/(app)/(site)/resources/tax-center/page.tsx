import type { Metadata } from "next";
import { PageBody, pageFrame, SiteFrame } from "@/components/site-frame";
import { getAreas, getPage } from "@/lib/cms";

export const metadata: Metadata = {
  title: "Tax center",
  description: "Official IRS and state links for forms, refunds, due dates, and recordkeeping.",
  alternates: { canonical: "/resources/tax-center" },
};

export default async function TaxCenterPage() {
  const [areas, page] = await Promise.all([getAreas(), getPage("taxCenterPage")]);
  return (
    <SiteFrame {...pageFrame(page)}>
      <section className="flex flex-col gap-3">
        <h2 className="font-serif text-2xl">{page.federalHeading}</h2>
        <ul className="flex flex-col gap-3">
          {page.federalLinks.map((item) => (
            <li key={item.id ?? item.href}>
              <a className="text-accent" href={item.href}>
                {item.label}
              </a>
              <p className="text-muted-foreground">{item.note}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="font-serif text-2xl">{page.statesHeading}</h2>
        <ul className="flex flex-col gap-2">
          {areas.map((area) => (
            <li key={area.slug}>
              <a className="text-accent" href={area.agencyUrl}>
                {area.agencyName}
              </a>
              <span className="text-muted-foreground">
                {" · "}
                <span>{area.name}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
      <PageBody body={page.body} />
    </SiteFrame>
  );
}
