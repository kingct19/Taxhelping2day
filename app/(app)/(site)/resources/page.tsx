import type { Metadata } from "next";
import { PageBody, pageFrame, SiteFrame } from "@/components/site-frame";
import { getPage, getSiteSettings } from "@/lib/cms";

export const metadata: Metadata = {
  title: "Resources",
  description: "What to gather before a TaxHelping2Day engagement, and how the client portal is used.",
  alternates: { canonical: "/resources" },
};

export default async function ResourcesPage() {
  const [{ documentsToBring, steps }, page] = await Promise.all([getSiteSettings(), getPage("resourcesPage")]);
  return (
    <SiteFrame {...pageFrame(page)}>
      <ul className="flex flex-col gap-3">
        {documentsToBring.map((item) => (
          <li key={item.id ?? item.name}>
            <p className="font-medium">{item.name}</p>
            <p className="text-muted-foreground">{item.detail}</p>
          </li>
        ))}
      </ul>
      <section className="flex flex-col gap-3">
        <h2 className="font-serif text-2xl">{page.stepsHeading}</h2>
        <ol className="flex flex-col gap-3">
          {steps.map((step) => (
            <li key={step.id ?? step.title}>
              <p className="font-medium">{step.title}</p>
              <p className="text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>
      <PageBody body={page.body} />
    </SiteFrame>
  );
}
