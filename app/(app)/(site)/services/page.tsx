import type { Metadata } from "next";
import Link from "next/link";
import { PageBody, pageFrame, SiteFrame } from "@/components/site-frame";
import { CoverImage } from "@/components/site-ui";
import { getPage, getServices } from "@/lib/cms";

export const metadata: Metadata = {
  title: "Services",
  description: "Tax preparation, bookkeeping, tax planning, and financial management for individuals, businesses, and non-profits.",
  alternates: { canonical: "/services" },
};

export default async function ServicesPage() {
  const [services, page] = await Promise.all([getServices(), getPage("servicesPage")]);
  return (
    <SiteFrame {...pageFrame(page)}>
      <div className="flex flex-col gap-6">
        {services.map((service) => (
          <Link
            key={service.slug}
            href={`/services/${service.slug}`}
            className="group grid gap-5 border-t pt-6 no-underline md:grid-cols-[14rem_1fr] md:items-center"
          >
            <span className="block">
              <CoverImage src={service.image} alt="" sizes="14rem" className="aspect-[16/10] rounded-2xl" />
            </span>
            <span className="flex flex-col gap-3">
              <h2 className="font-serif text-2xl">{service.title}</h2>
              <p className="text-pretty text-muted-foreground">{service.summary}</p>
              <ul className="flex flex-col gap-1 text-sm text-foreground">
                {service.includes.map((item) => (
                  <li key={item.id ?? item.title}>{item.title}</li>
                ))}
              </ul>
            </span>
          </Link>
        ))}
      </div>
      <PageBody body={page.body} />
    </SiteFrame>
  );
}
