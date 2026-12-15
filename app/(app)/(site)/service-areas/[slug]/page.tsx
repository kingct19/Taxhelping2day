import { stripMarkers } from "@focus-reactive/payload-plugin-visual-editing";
import { visualEditingField } from "@focus-reactive/payload-plugin-visual-editing/client";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageBody, SiteFrame } from "@/components/site-frame";
import { getArea, getAreas, getServices, getSiteSettings } from "@/lib/cms";
import { siteUrl } from "@/lib/firm";
import { previewing } from "@/lib/cms-preview";
import { fillState } from "@/lib/site-pages";

export async function generateStaticParams() {
  return (await getAreas()).map((area) => ({ slug: area.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const area = await getArea(slug);
  if (!area) {
    return {};
  }
  return {
    title: stripMarkers(fillState((await getSiteSettings()).areaTemplate.titleTemplate, area.name)),
    description: area.summary,
    alternates: { canonical: `/service-areas/${area.slug}` },
  };
}

export default async function ServiceAreaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const area = await getArea(slug);
  if (!area) {
    notFound();
  }
  const [services, { areaTemplate, documentsToBring, firm, steps }, draft] = await Promise.all([getServices(), getSiteSettings(), previewing()]);
  const name = stripMarkers(area.name);
  const templateField = (path: keyof typeof areaTemplate) => (draft ? visualEditingField({ global: "siteSettings" }, `areaTemplate.${path}`) : {});
  const heading = (path: "filingHeading" | "offerHeading" | "beginHeading" | "readyHeading") => (
    <h2 className="font-serif text-2xl" {...templateField(path)}>
      {fillState(stripMarkers(areaTemplate[path]), name)}
    </h2>
  );

  const place = {
    "@context": "https://schema.org",
    "@type": "AccountingService",
    name: `${firm.legalName} — ${name}`,
    url: `${siteUrl}/service-areas/${area.slug}`,
    telephone: firm.phoneHref.replace("tel:", ""),
    areaServed: { "@type": "State", name },
    address: {
      "@type": "PostalAddress",
      streetAddress: firm.mailingAddress,
      addressLocality: firm.city,
      addressRegion: firm.region,
      postalCode: firm.postalCode,
      addressCountry: "US",
    },
  };

  return (
    <SiteFrame
      eyebrow="Service area"
      title={fillState(stripMarkers(areaTemplate.titleTemplate), name)}
      titleAttributes={templateField("titleTemplate")}
      lede={area.summary}
      image={area.image}
      imageAlt={area.imageAlt}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(stripMarkers(place)),
        }}
      />
      <section className="flex flex-col gap-3">
        {heading("filingHeading")}
        <p className="text-pretty">{area.filing}</p>
        <p className="text-pretty">{area.focus}</p>
      </section>
      <section className="flex flex-col gap-6">
        {heading("offerHeading")}
        {services.map((service) => (
          <div key={service.slug} className="flex flex-col gap-3 border-t pt-6">
            <h3 className="font-serif text-xl">
              <Link href={`/services/${service.slug}`} className="hover:text-accent">
                {service.title}
              </Link>
            </h3>
            <p className="text-pretty">{service.summary}</p>
            <ul className="flex flex-col gap-2">
              {service.includes.map((item) => (
                <li key={item.id ?? item.title}>
                  <p className="font-medium">{item.title}</p>
                  <p className="text-muted-foreground">{item.body}</p>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      <section className="flex flex-col gap-3">
        {heading("beginHeading")}
        <p className="text-pretty">{area.local}</p>
        <ol className="flex flex-col gap-4">
          {steps.map((step, index) => (
            <li key={step.id ?? step.title}>
              <p className="font-medium">
                0{index + 1} <span>{step.title}</span>
              </p>
              <p className="text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>
      <section className="flex flex-col gap-3">
        {heading("readyHeading")}
        <ul className="flex flex-col gap-3">
          {documentsToBring.map((item) => (
            <li key={item.id ?? item.name}>
              <p className="font-medium">{item.name}</p>
              <p className="text-muted-foreground">{item.detail}</p>
            </li>
          ))}
        </ul>
      </section>
      <p className="text-pretty">
        <span>{areaTemplate.agencyIntro}</span>{" "}
        <a className="text-accent" href={area.agencyUrl}>
          {area.agencyName}
        </a>
        .
      </p>
      <div>
        <PageBody body={areaTemplate.closing} />
      </div>
    </SiteFrame>
  );
}
