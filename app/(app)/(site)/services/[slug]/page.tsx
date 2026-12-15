import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, SiteFrame } from "@/components/site-frame";
import { getService, getServices, getSiteSettings } from "@/lib/cms";

export async function generateStaticParams() {
  return (await getServices()).map((service) => ({ slug: service.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const service = await getService(slug);
  if (!service) {
    return {};
  }
  return {
    title: service.title,
    description: service.summary,
    alternates: { canonical: `/services/${service.slug}` },
  };
}

export default async function ServicePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [service, { serviceTemplate }] = await Promise.all([getService(slug), getSiteSettings()]);
  if (!service) {
    notFound();
  }

  return (
    <SiteFrame eyebrow="Services" title={service.title} lede={service.lede} image={service.image} imageAlt={service.imageAlt}>
      <div className="flex flex-col gap-10">
        {service.sections.map((section) => (
          <section key={section.id ?? section.heading} className="flex flex-col gap-3">
            <h2 className="font-serif text-2xl">{section.heading}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph} className="text-pretty">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>
      <section className="flex flex-col gap-4">
        <h2 className="font-serif text-2xl">{serviceTemplate.includesHeading}</h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {service.includes.map((item) => (
            <li key={item.id ?? item.title} className="flex flex-col gap-2 rounded-2xl border border-border bg-white p-5">
              <p className="font-medium">{item.title}</p>
              <p className="text-muted-foreground">{item.body}</p>
            </li>
          ))}
        </ul>
      </section>
      <div>
        <PageBody body={serviceTemplate.closing} />
      </div>
    </SiteFrame>
  );
}
