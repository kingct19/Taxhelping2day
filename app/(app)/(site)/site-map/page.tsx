import type { Metadata } from "next";
import Link from "next/link";
import { PageBody, pageFrame, SiteFrame } from "@/components/site-frame";
import { getAreas, getPage, getServices } from "@/lib/cms";

export const metadata: Metadata = {
  title: "Site map",
  description: "Every public page on the TaxHelping2Day website.",
  alternates: { canonical: "/site-map" },
};

export default async function SiteMapPage() {
  const [services, areas, page] = await Promise.all([getServices(), getAreas(), getPage("siteMapPage")]);
  return (
    <SiteFrame {...pageFrame(page)}>
      <section className="flex flex-col gap-2">
        <h2 className="font-serif text-2xl">{page.firmHeading}</h2>
        {page.firmLinks.map((link) => (
          <Link key={link.id ?? link.href} href={link.href} className="hover:text-accent">
            <span>{link.label}</span>
          </Link>
        ))}
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="font-serif text-2xl">{page.servicesHeading}</h2>
        <Link href="/services" className="hover:text-accent">
          {page.allServicesLabel}
        </Link>
        {services.map((service) => (
          <Link key={service.slug} href={`/services/${service.slug}`} className="hover:text-accent">
            {service.title}
          </Link>
        ))}
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="font-serif text-2xl">{page.areasHeading}</h2>
        <Link href="/service-areas" className="hover:text-accent">
          {page.allAreasLabel}
        </Link>
        {areas.map((area) => (
          <Link key={area.slug} href={`/service-areas/${area.slug}`} className="hover:text-accent">
            {area.name}
          </Link>
        ))}
      </section>
      <PageBody body={page.body} />
    </SiteFrame>
  );
}
