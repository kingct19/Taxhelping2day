import { stripMarkers } from "@focus-reactive/payload-plugin-visual-editing";
import { headers } from "next/headers";
import { CmsVisualEditing } from "@/components/cms-visual-editing";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { firm as firmProfile, siteUrl } from "@/lib/firm";
import { getAreas, getSiteSettings, type SiteSettings } from "@/lib/cms";
import { previewing } from "@/lib/cms-preview";
import type { ServiceArea } from "@/lib/site-content";

function organization(areas: ServiceArea[], firm: SiteSettings["firm"]) {
  return {
    "@context": "https://schema.org",
    "@type": "AccountingService",
    name: firm.legalName,
    url: siteUrl,
    image: `${siteUrl}/brand/banner.jpg`,
    telephone: firm.phoneHref.replace("tel:", ""),
    email: firm.email,
    priceRange: "$$",
    description: firmProfile.intro,
    address: {
      "@type": "PostalAddress",
      streetAddress: firm.mailingAddress,
      addressLocality: firm.city,
      addressRegion: firm.region,
      postalCode: firm.postalCode,
      addressCountry: "US",
    },
    areaServed: areas.map((area) => ({ "@type": "State", name: area.name })),
    founder: {
      "@type": "Person",
      name: "Laura Wallace",
      jobTitle: "Enrolled Agent",
    },
    sameAs: [firm.facebook, firm.instagram],
  };
}

async function editorOrigin(): Promise<string> {
  const request = await headers();
  const host = request.get("x-forwarded-host") ?? request.get("host") ?? new URL(siteUrl).host;
  const protocol = request.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${protocol}://${host}`;
}

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [areas, { firm }, draft] = await Promise.all([getAreas(), getSiteSettings(), previewing()]);
  return (
    <div className="site min-h-full min-w-0 overflow-x-clip bg-background text-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(stripMarkers(organization(areas, firm))),
        }}
      />
      <CmsVisualEditing draft={draft} origin={draft ? await editorOrigin() : undefined}>
        <SiteHeader />
        <main>{children}</main>
        <SiteFooter />
      </CmsVisualEditing>
    </div>
  );
}
