import { stripMarkers } from "@focus-reactive/payload-plugin-visual-editing";
import type { Metadata } from "next";
import { PageBody, pageFrame, SiteFrame } from "@/components/site-frame";
import { getPage, getSiteSettings } from "@/lib/cms";

export const metadata: Metadata = {
  title: "Questions",
  description: "Common questions about TaxHelping2Day, the client portal, and where the practice works.",
  alternates: { canonical: "/faq" },
};

export default async function FaqPage() {
  const [{ faqs }, page] = await Promise.all([getSiteSettings(), getPage("faqPage")]);
  const schema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };
  return (
    <SiteFrame {...pageFrame(page)}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(stripMarkers(schema)),
        }}
      />
      <div className="flex flex-col gap-6">
        {faqs.map((faq) => (
          <section key={faq.id ?? faq.question} className="flex flex-col gap-2">
            <h2 className="font-serif text-2xl">{faq.question}</h2>
            <p className="text-pretty">{faq.answer}</p>
          </section>
        ))}
      </div>
      <PageBody body={page.body} />
    </SiteFrame>
  );
}
